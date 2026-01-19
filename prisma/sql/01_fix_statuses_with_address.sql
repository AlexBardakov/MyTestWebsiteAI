UPDATE "Order"
SET deliveryAddress = COALESCE(deliveryAddress, address)
WHERE address IS NOT NULL AND (deliveryAddress IS NULL OR deliveryAddress = '');
