-- Pending table drinks are ready for the waiter and already on the table account.
UPDATE kds_tasks k
JOIN orders o ON o.id=k.order_id
JOIN order_items oi ON oi.id=k.order_item_id
JOIN order_item_flavors f ON f.order_item_id=oi.id
JOIN products p ON p.id=f.product_id
SET k.status='DONE', k.completed_at=COALESCE(k.completed_at,NOW())
WHERE o.channel IN ('TABLE','ASSISTED') AND o.status NOT IN ('CANCELLED','FINALIZED','DELIVERED')
  AND p.station='CASHIER' AND k.status IN ('WAITING','READY','IN_PROGRESS');

UPDATE order_items oi
JOIN orders o ON o.id=oi.order_id
JOIN order_item_flavors f ON f.order_item_id=oi.id
JOIN products p ON p.id=f.product_id
SET oi.service_timing='NOW', oi.service_status='READY', oi.service_ready_at=COALESCE(oi.service_ready_at,NOW())
WHERE o.channel IN ('TABLE','ASSISTED') AND o.status NOT IN ('CANCELLED','FINALIZED','DELIVERED')
  AND p.station='CASHIER' AND oi.service_status='WAITING';
