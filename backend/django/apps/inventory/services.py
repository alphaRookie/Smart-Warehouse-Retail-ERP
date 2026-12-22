from .models import Product, Sales, Shelf, OrderPrediction, SpoilageCheck, ProductShelf, Notification
from datetime import timedelta, date, datetime
from django.utils import timezone
from rest_framework.exceptions import ValidationError, APIException
from django.db.models.functions import Coalesce
from django.db.models import Count, Q, F, Sum, Subquery, OuterRef, Exists
from django.db import transaction
from asgiref.sync import sync_to_async
from django_celery_beat.models import PeriodicTask, CrontabSchedule

import httpx
import os
import logging
import json

from inventory.analytics.services import invalidate_analytics_cache


class ProductService(): 
    @staticmethod
    def _sync_shelf_stock(shelf: Shelf):
        # Sum actual ProductShelf rows so manual += or -= calculation wont drift out of sync (they suppose to represent same result)
        total = shelf.product_allocations.aggregate(total=Sum("quantity"))["total"] or 0
        shelf.current_stock = total
        shelf.save(update_fields=["current_stock"])


    @staticmethod
    def _increase_stock(product: Product, shelf_alloc): #auto-increase currect stock when new product added/patched
        for item in shelf_alloc: 
            shelf = item["shelf"]
            qty = item["quantity"]
           
            existing_link = ProductShelf.objects.filter(product=product, shelf=shelf).first() # Check if this spesifc product-shelf link already exists in the 3rd table

            if existing_link is None: # 1. if the product is not exist, we create new one
                shelf.current_stock += qty # add with whatever the quantity user put

                ProductShelf.objects.create(
                    product=product,
                    shelf=shelf,
                    quantity=qty
                )
                shelf.save()
            
            else: # 2. if the product link already exist, we do Patch
                qty_diff = qty - existing_link.quantity # new qty typed - old qty from DB
                shelf.current_stock += qty_diff # update the value in shelf table
                shelf.save()

                existing_link.quantity = qty # update value in ProductShelf table
                existing_link.save()

            ProductService._sync_shelf_stock(shelf) # recompute true shelf stock from all ProductShelf rows

                
    @staticmethod
    @transaction.atomic # if fails midways, must start over, dont let db to be inconsistent
    def save_product(*, product: Product | None=None, **kwargs):

        # remove non-model fields before instantiate model (gets extracted into the variable 'shelf_alloc')
        shelf_alloc = kwargs.pop("shelf_allocations", None)
        
        if product:
            for key, value in kwargs.items():   # Step 1: Loop through all valued fields from kwargs
                setattr(product, key, value)    # Step 2: Assign the valued field directly to the object (product.field = value)
        else:
            product = Product(**kwargs)

        # fallback if shelf_allocation field is empty during patch
        if shelf_alloc is None and product: 
            shelf_alloc = [
                {"shelf": ps.shelf, "quantity": ps.quantity}
                for ps in product.shelf_allocations.all()
            ]
        
        # Validation 1
        if shelf_alloc:
            for item in shelf_alloc: # unpack the payload (it's a list of dictionaries)
                shelf = item["shelf"]
                qty = item["quantity"]

                # 2 lines below is to handle when patching (when PATCH we need true available space, not user input quantity like when POST)
                existing_link = (
                    ProductShelf.objects.filter(product=product, shelf=shelf).first() 
                    if product.pk else None
                )
                old_qty = existing_link.quantity if existing_link else 0

                available_space = (shelf.max_shelf_capacity - shelf.current_stock) + old_qty
                if qty > available_space:
                    raise ValidationError(f"Can't fit {qty} units on shelf id '{shelf.id}', space remaining: {available_space} ")

        # Validation 2
        if product.selling_price and product.unit_cost:
            if product.selling_price < product.unit_cost:
                raise ValidationError("Selling price cannot be lower than unit cost (negative profit margin)")
            
        # Validation 3: only run past-date check if: create new prod, explicitly change the date
        # need this so i can bypass when restoring deleted expired product
        is_soft_deleting = kwargs.get("is_deleted") is True or product.is_deleted
        if not is_soft_deleting and ("expire_date" in kwargs or product.pk is None):
            if product.expire_date and product.expire_date <= timezone.localdate():
                raise ValidationError("Cannot add or update product with an expiration date in the past")
        
        # Validation 4
        if shelf_alloc:

            target_shelf = [item["shelf"] for item in shelf_alloc] # unpack with list comprehensive
            existing_name = Product.objects.filter(name__iexact=product.name, shelves__in=target_shelf) #Case-insensitive check

            if product: # Only exclude if product actually exists btw
                existing_name = existing_name.exclude(id=product.id) # "Look for other products with this name, but ignore the product I am currently editing"
            if existing_name.exists():
                raise ValidationError(f"A product named '{product.name}' already exists on this shelf")

        # M2M Validations
        if shelf_alloc is not None:
            # Validation 5
            if len(shelf_alloc) == 0:
                raise ValidationError("Product must be assigned to at least one shelf.")

            # Validation 6
            qty_pershelf = [item.get("quantity", 0) for item in shelf_alloc] #safely return 0
            if product.quantity != sum(qty_pershelf):
                raise ValidationError(f"The total quantity of a product ({product.quantity}) must match the number of product to be assign in each shelves")

        # must save product first so it gets a database ID for the intermed table 
        # unlike during decrease, in there no need to save first bcoz prod.id already exist
        product.save()

        ProductService._increase_stock(product=product, shelf_alloc=shelf_alloc)
        invalidate_analytics_cache()  # clear stale Redis cache after product/allocation changes
            
        return product
    

    @staticmethod
    @transaction.atomic
    def delete_product(product: Product):
        prod_shelf = product.shelf_allocations.all()  # grab shelf allocations for this product (re)
        for item in prod_shelf:
            # prevent going below 0 if shelf stock was already lower than allocation
            if item.shelf.current_stock >= item.quantity:
                item.shelf.current_stock -= item.quantity
            else:
                item.shelf.current_stock = 0
            item.shelf.save()

            # zero out allocation quantity after draining shelf
            item.quantity = 0
            item.save()

            ProductService._sync_shelf_stock(item.shelf) # recompute true shelf stock from all ProductShelf rows

        product.quantity = 0  # clear total product quantity on delete
        product.is_deleted = True  # soft-delete flag
        product.save()

        invalidate_analytics_cache()  # drop deleted product from cached dead-stock & shelf charts
        return product


class ShelfService():

    @staticmethod
    def save_shelf(*, shelf: Shelf | None=None, **kwargs):
        # update / create object in RAM
        if shelf:
            for key, value in kwargs.items():      
                setattr(shelf, key, value)         
        else:
            shelf = Shelf(**kwargs)

        # validate the object saved in RAM
        if shelf.max_shelf_capacity < shelf.current_stock:
            raise ValidationError(f"Cannot change the max capacity to be lower than current stock ({shelf.current_stock})")

        shelf.save() # commit to DB
        invalidate_analytics_cache()  # refresh cached shelf utilization after capacity/category edits
        return shelf


class SalesService():
    @staticmethod
    def _decrease_stock(sales: Sales): # auto-decrease quantity and currect stock when sales triggered

        # feature: automatically switch the to another shelf if one shelf (that carries a spesific prod) is empty
        quantity_wanted = sales.quantity_sold

        # Lock shelf allocations & related shelves to prevent race conditions
        allocations = (
            ProductShelf.objects.select_for_update()
            .select_related("shelf")
            .filter(product=sales.product)
            .order_by("id")
        )
        for alloc in allocations:
            if quantity_wanted <= 0:
                break

            # when enough stock. It deducts quantity_wanted, sets it to = 0, updates Shelf #1, and on the next loop, bcoz now quantity_wanted <= 0 it triggers break in next iteration
            if alloc.quantity >= quantity_wanted: # when first shelf is enough, stop it
                alloc.quantity -= quantity_wanted
                alloc.shelf.current_stock -= quantity_wanted
                quantity_wanted = 0

            # user ask 50q product A, prod A spread across s1=10, s2=15, s3=15, s4=20.. it drains shelf 1,2,3 and left shelf 4 with 10
            else:
                quantity_wanted -= alloc.quantity
                alloc.shelf.current_stock -= alloc.quantity # deducts ONLY Product A's count from the total capacity of that shelf
                alloc.quantity = 0 # emptied Prod A from shelf 1,2,3 (4 has remaining)

            alloc.shelf.save()
            alloc.save()
            ProductService._sync_shelf_stock(alloc.shelf) # recompute true shelf stock from all ProductShelf rows
            print(f"Shelf ID {alloc.shelf.id} remaining stock for product: {alloc.quantity}") #show result in terminal for debugging

        sales.product.quantity -= sales.quantity_sold # decrease total quantity of a product (generally, not divided by shelves)
        sales.product.save()
        return sales


    @staticmethod
    @transaction.atomic # needed for select_for_update() to work
    def save_sales(**kwargs):
        
        # Instantiate in RAM, dont save directly by 'Sales.object.create'
        sales = Sales(**kwargs) 

        # if multiple cashier sells the same product at the same moment (delay for few milisecond till the first finish)
        # only lock 'product' part bcoz 2 ppl can reads the same product in db, but post different 'quantity_sold'
        sales.product = Product.objects.select_for_update().get(pk=sales.product.pk)

        if sales.quantity_sold <= 0:
            raise ValidationError("Quantity sold must be greater than zero.")
        if sales.product.expire_date <= timezone.localdate():
            raise ValidationError("Cannot sell expired products.")
        if sales.quantity_sold > sales.product.quantity: # use quantity bcoz it represent all quanty of a product, if i use shelf make no sense, bcoz a prod can be in multip shelfs
            raise ValidationError(f"Not enough stock for {sales.product.name}. Remaining stock: {sales.product.quantity} ")

        sales.total_revenue = sales.quantity_sold * sales.product.selling_price # logic to auto-create 'total_revenue' field

        SalesService._decrease_stock(sales=sales) # still using what stored in RAM
        sales.save()
        invalidate_analytics_cache() # wipes old redis cache after sales created
        return sales


class OrderPredictionService():

    @staticmethod
    async def fetch_single_prediction(product:Product, lookback_days=None, target_days=None): # assign lookback & target as 'None' makes them Optional param
        """ Sends a single product data to FastAPI and returns the prediction numbers. """

        # If client didn't send a parameter, use .env default
        lookback = int(lookback_days or os.getenv("LOOKBACK_DAYS_SALES", 3))
        target = int(target_days or os.getenv("TARGET_DAYS_PREDICTION", 3))

        if lookback < 1:
            raise ValidationError("Cannot lookback the sales data happened less than 1 day")
        if target < 1:
            raise ValidationError("Target days prediction must be at least 1 day.")
        if target > 5:
            raise ValidationError(f"Cannot predict for {target} days as OpenWeatherMap free tier forecast limit to 5 days.")
        if product.is_deleted == True:
            raise ValidationError("Cannot predict deleted product")
        if product.is_expired == True:
            raise ValidationError("Cannot predict expired product")

        # FastAPI URL endpoint (will automatically switch to docker DNS if run by docker)
        fastapi_host = os.getenv("FASTAPI_URL", "http://127.0.0.1:8001") # in docker, "os.getenv" will refer to env section in d-compose 
        url = f"{fastapi_host}/api/predict-single"

        # --- Read from DB ---
        # find out how many product is sold based on each different types in the last ... days
        demand = await Sales.objects \
            .filter(product=product, created_at__gte= timezone.now() - timedelta(days=lookback)) \
            .aaggregate(base_demand=Coalesce(Sum("quantity_sold"), 0)) # use async database query (aaggregate)

        # Cold start check 
        sales_count = await sync_to_async(product.sales_set.count)() #type:ignore

        # Request data to be sent to Fast api
        payload = {
            "product_id": product.id,
            "product_type": product.type,
            "base_demand": int(demand["base_demand"] / lookback), # divide by ... to get daily baseline
            "current_stock": int(product.quantity) if product else 0, # explicitly, bcoz from a web form, they usually come in as strings
            "target_days_prediction": int(target),
            "historical_sales": sales_count,
        }

        # --- External Network Call ---
        try:
            async with httpx.AsyncClient() as client: # 1 call = 1 connection setup per product
                response = await client.post(url, json=payload, timeout=5) # send the payload data to target URL to be processed within 5 seconds
            
            if response.status_code == 200:
                # 1.save to DB (Convert raw JSON text into db rows directly)
                prediction_obj = await OrderPrediction.objects.acreate( # use async create method (acreate)
                    product=product,
                    demand_prediction=response.json()["predicted_demand"],
                    order_suggestion=response.json()["suggested_order"],
                    target_timing=timezone.localdate() + timedelta(days=target)
                )

                # 2.Return a dictionary so ai_data.get() can works in views
                return {
                    "predicted_demand": prediction_obj.demand_prediction,
                    "suggested_order": prediction_obj.order_suggestion
                }
            print(f"FastAPI Error Response ({response.status_code}): {response.text}")
            return None
        
        except Exception as e:
            print(f"Error in single prediction: {str(e)}")
            return None


    @staticmethod 
    async def fetch_batch_prediction(lookback_days=None, target_days=None):
        """ Sends all products data to FastAPI and returns the prediction numbers. """

        # If client didn't send a parameter, use .env default
        lookback = int(lookback_days or os.getenv("LOOKBACK_DAYS_SALES", 3))
        target = int(target_days or os.getenv("TARGET_DAYS_PREDICTION", 3))

        if lookback < 1:
            raise ValidationError("Cannot lookback the sales data happened less than 1 day")
        if target < 1:
            raise ValidationError("Target days prediction must be at least 1 day.")
        if target > 5:
            raise ValidationError(f"Cannot predict for {target} days as OpenWeatherMap free tier forecast limit to 5 days.")

        # FastAPI URL endpoint
        fastapi_host = os.getenv("FASTAPI_URL", "http://127.0.0.1:8001")  # will automatically switch to docker DNS if run by docker
        url = f"{fastapi_host}/api/predict-batch"

        payload = [] # hold 'list' of data to be sent out to Fast Api
        
        # Inner Query: find out how much this product is sold in the last ... days (iterate each diff pk)
        sales_subquery = Sales.objects \
            .filter(
                product=OuterRef('pk'), # "OuterRef('pk')" wait until the outer query gives a specific Product ID, then it find all sales matching that ID
                created_at__gte=timezone.now() - timedelta(days=lookback)
            ) \
            .values('product') \
            .annotate(total=Coalesce(Sum("quantity_sold"), 0)) \
            .values('total') # 1st values (to group all sales for this product).. 2nd values(to hand back result and throw away other sales column)

        # Outer Query: For every product, run the inner sales_subquery. If it returns NULL, force it to 0, and attach that number to the product under name "base_demand"
        products = Product.objects \
            .filter(is_deleted=False) \
            .annotate(base_demand=Coalesce(Subquery(sales_subquery), 0)) # Coalesce handles NULL when no sales happen yet for a product

        async for product in products:
            # Check is_expired and quantity here in Python (where @property works perfectly)
            if product.is_expired or product.quantity <= 0:
                continue

            # Cold start check 
            sales_count = await sync_to_async(product.sales_set.count)() #type:ignore

            # Request data to be sent to Fast api (Stored in Dictionary)
            payload.append({
                "product_id": product.id,
                "product_type": product.type, 
                "base_demand": int(product.base_demand / lookback), # divide by ... to get daily baseline  #type:ignore
                "current_stock": int(product.quantity), 
                "target_days_prediction": int(target),
                "historical_sales": sales_count,
            })

        # WRAP IT in a Dict to macth BatchPredictionRequest in main.py
        custom_payload = {
            "target_days_prediction": int(target),
            "requests_list": payload,
        }
            
        try: #safely catch any error happened inside try block
            async with httpx.AsyncClient() as client:
                response = await client.post(url, json=custom_payload, timeout=5) # send the payload data to target URL to be processed within 5 seconds
            
            if response.status_code == 200:
                new_records = [
                    OrderPrediction( # Stored in Model Instance
                        product_id = item["product_id"],  # access its ID by '_' (while '__' only for DB query)
                        demand_prediction = item["predicted_demand"], 
                        order_suggestion = item["suggested_order"],
                        target_timing = timezone.localdate() + timedelta(days=target)
                    )
                    # LOOP COMPREHENSIVE. It loops through all prediction dict returned by FastAPI
                    for item in response.json() 
                ]

                # WRAP DB SAVE IN sync_to_async TO FIX Async Context Error
                if new_records:
                    await sync_to_async(OrderPrediction.objects.bulk_create)(new_records)

                return response.json() # returning the raw JSON list from FastAPI sitting in Python memory (React need to render it)

            print(f"FastAPI Error Response ({response.status_code}): {response.text}")
            return None
        
        except Exception as e:
            print(f"Error in batch prediction: {str(e)}")
            return None # If connection failed or timed out


    @staticmethod
    async def get_raw_batch_predictions(lookback_days=None, target_days=None):
        """ 
        Fetches real-time predictions for all products. Does not save result in DB.
        Returns a dictionary mapping: { product_id: predicted_demand }
        """

        # If client didn't send a parameter, use .env default
        lookback = int(lookback_days or os.getenv("LOOKBACK_DAYS_SALES", 3))
        target = int(target_days or os.getenv("TARGET_DAYS_PREDICTION", 3))

        fastapi_host = os.getenv("FASTAPI_URL", "http://127.0.0.1:8001")
        url = f"{fastapi_host}/api/predict-batch"

        # Build payload in memory
        sales_subquery = Sales.objects \
            .filter(product=OuterRef('pk'), created_at__gte=timezone.now() - timedelta(days=lookback)) \
            .values('product') \
            .annotate(total=Coalesce(Sum("quantity_sold"), 0)) \
            .values('total')

        products = Product.objects \
            .filter(is_deleted=False) \
            .annotate(base_demand=Coalesce(Subquery(sales_subquery), 0))

        payload = []
        async for product in products:
            # Cold start check 
            sales_count = await sync_to_async(product.sales_set.count)() #type:ignore

            payload.append({
                "product_id": product.id,
                "product_type": product.type,
                "base_demand": int(product.base_demand / lookback), # type: ignore
                "current_stock": int(product.quantity),
                "target_days_prediction": int(target),
                "historical_sales": sales_count,
            })

        custom_payload = {
            "target_days_prediction": int(target),
            "requests_list": payload,
        }

        try:
            async with httpx.AsyncClient() as client:
                response = await client.post(url, json=custom_payload, timeout=5)

            if response.status_code == 200:
                # Build simple lookup table in memory: {101: 25, 102: 4, ...}
                return {
                    item["product_id"]: item["predicted_demand"] 
                    for item in response.json()
                }
            print(f"FastAPI Error Response ({response.status_code}): {response.text}")
            return None
        except Exception as e:
            print(f"Error fetching in-memory predictions: {str(e)}")
            return None # so when failed connect to Fastapi, it raise validation by check_spoilage



class SpoilageCheckService():
    @staticmethod
    async def check_spoilage(lookback_days=None, target_days=None, days_to_expire=None):

        notifications_count = 0
        show_result = []
        spoilage_records = []
        notification_records = []

        # Get real-time predictions in memory (no OrderPrediction DB rows created)
        predictions = await OrderPredictionService.get_raw_batch_predictions(lookback_days, target_days)
        if predictions is None:
            raise APIException({"service_err": "Prediction service (FastAPI) is offline. Spoilage check aborted"})

        # If client didn't send a parameter, use .env default
        target_days = int(target_days or os.getenv("TARGET_DAYS_PREDICTION", 3))
        days_to_expire = int(days_to_expire or os.getenv("DAYS_TO_EXPIRE", 14))

        # inner query: Find existing unread notifications subquery
        notif_subquery = SpoilageCheck.objects.filter(
            product=OuterRef('pk'), # "Find any unread notification where the product matches the outer product's ID"
        )

        # Outer query
        almost_expired_prod = Product.objects \
            .filter(expire_date__lt = timezone.localdate() + timedelta(days=days_to_expire), is_deleted=False) \
            .annotate(has_unread_notif=Exists(notif_subquery))

        # loop through each expiring product
        async for prod in almost_expired_prod:
            
            stock_left = prod.quantity # each leftover stock of these expiring prod
            raw_predicted_demand = predictions.get(prod.id) # get from fast_api (missing value handled above)

            # "how much expected to be sold before the expiration date?"
            # bcoz "target_days" max to 5 but "days_to_expire" can exceed, so we take daily demand rate and multiply by remaining expiration
            daily_demand = raw_predicted_demand / target_days # type:ignore
            remaining_days = max((prod.expire_date - timezone.localdate()).days, 0)
            expected_sales = daily_demand * remaining_days

            spoilage_risk = stock_left - expected_sales
            if spoilage_risk <= 0:# Stock will be sold out before expired (No alert needed) 
                continue 
            
            else: # Spoilage risk detected!
                if not prod.has_unread_notif: #type:ignore

                    potential_financial_loss = spoilage_risk * float(prod.unit_cost)
                    waste_percentage = (spoilage_risk / stock_left) if stock_left > 0 else 0

                    # If money lost is over $n OR if n% of the stock will be expired
                    if potential_financial_loss >= 100.00 or waste_percentage >= 0.30:
                        risk_level = SpoilageCheck.Level.DANGER
                    else:
                        risk_level = SpoilageCheck.Level.WARNING

                    msg_text = (
                        f"Expires in {prod.shelf_life}d · Stock: {stock_left} vs. Demand: {raw_predicted_demand} (~{int(spoilage_risk)} units at risk)"
                    )

                    # Append to SpoilageCheck history model
                    spoilage_records.append(
                        SpoilageCheck(
                            product=prod,
                            level=risk_level,
                            message=msg_text
                        )
                    )

                    # Append to the AppNotification inbox 
                    notification_records.append(
                        Notification(
                            product=prod,
                            category=Notification.Category.SPOILAGE,
                            level=risk_level,
                            message=msg_text
                        )
                    )

        # bulk both to database
        if notification_records:
            await Notification.objects.abulk_create(notification_records)

        if spoilage_records:
            # 1. bulk save to DB
            await SpoilageCheck.objects.abulk_create(spoilage_records) 

            # 2. Build phone notification message
            msg = (
                f"🚨 <b>Spoilage Alert Triggered!</b>\n"
                f"Created <b>{len(spoilage_records)}</b> new warning alerts.\n\n"
            )
            
            # Create notification message 
            for item in show_result:
                msg += f"• <b>{item['product_name']}</b>: Risk of {item['spoilage_risk']} units\n"

            # 3. Send straight to Telegram lock screen
            await TelegramBot.send_alert(msg)

        return {
            "notif_count": f"Spoilage check completed. {notifications_count} new alerts created.",
            "result": show_result if notifications_count>0 else "No new potential spoilage found, please check inbox to see previous notifications created."
        }



# logging records events quietly. It writes a message to a background log file or server console without stopping the code like in "raise"
logger = logging.getLogger(__name__)

class TelegramBot():
    @staticmethod
    async def send_alert(message: str):
        """Sends an async message to Telegram account using HTTPX"""

        bot_token = os.getenv("TELEGRAM_BOT_TOKEN", None)
        chat_id = os.getenv("TELEGRAM_CHAT_ID", None)
        if not bot_token or not chat_id:
            logger.warning("Telegram Bot Token or Chat ID is missing.")
            return False

        url = f"https://api.telegram.org/bot{bot_token}/sendMessage"
        payload = {
            "chat_id": chat_id,
            "text": message,
            "parse_mode": "HTML"
        }

        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                response = await client.post(url, json=payload)
                return response.status_code == 200
        except Exception as e:
            logger.error(f"Failed to send Telegram alert: {e}")
            return False



class TaskScheduler():

    @staticmethod
    def seed_default_tasks():
        """ Creates default PeriodicTask rows if they don't exist yet. """
        
        DEFAULT_TASKS = [
            {
                'name': 'run-spoilage-check',
                'path': 'inventory.tasks.run_auto_spoilage_check',
                'hour': 0,
                'minute': 0,
                'every_n_days': 0,
            },
            {
                'name': 'run-order-predictions',
                'path': 'inventory.tasks.run_auto_orderpred_check',
                'hour': 0,
                'minute': 0,
                'every_n_days': 0,
            },
        ]
        
        for item in DEFAULT_TASKS:
            # Both are built-in model from django-celery-beat(must follow exact naming)
            # 1. Ensure the default crontab exists
            crontab, _ = CrontabSchedule.objects.get_or_create(
                minute=str(item['minute']),
                hour=str(item['hour']),
                day_of_month=f"{item['every_n_days']}", # Celery Beat requires cron syntax ("*/N") to handle interval-based calendar days
                month_of_year='*',
                day_of_week='*',
            )

            # 2. Create the task only if missing
            PeriodicTask.objects.get_or_create(
                name=item['name'],
                defaults={
                    'task': item['path'],
                    'crontab': crontab,
                    'enabled': False,
                    'args': json.dumps([]),
                }
            )

    @staticmethod
    def update_task_schedule(
        task_name: str, 
        task_path: str, 
        hour: int | None = None, 
        minute: int | None = None, 
        every_n_days: int | None = None, 
        enabled: bool | None = None
    ):
        """ Updates timing or enabled status for an existing task. """
        try:
            periodic_task = PeriodicTask.objects.get(name=task_name)
        except PeriodicTask.DoesNotExist:
            return None

        if enabled is not None:
            periodic_task.enabled = enabled

        if all(v is not None for v in [hour, minute, every_n_days]):
            crontab_schedule, _ = CrontabSchedule.objects.get_or_create(
                minute=str(minute),
                hour=str(hour),
                day_of_month=f"*/{every_n_days}",
                month_of_year='*',
                day_of_week='*',
            )
            periodic_task.crontab = crontab_schedule
            periodic_task.task = task_path

        periodic_task.save()
        return periodic_task
