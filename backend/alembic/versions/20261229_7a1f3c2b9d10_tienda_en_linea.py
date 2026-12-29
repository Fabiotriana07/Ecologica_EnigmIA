"""tienda en linea

Pasa del marketplace a la tienda de la empresa: retira publicaciones, ofertas, ventas entre
personas, reportes y el chat/reseñas anteriores; quita los campos de vendedor de `users` y crea
productos, direcciones, tarifas de envío, pedidos, pagos, reseñas verificadas y chat con la tienda.

Revision ID: 7a1f3c2b9d10
Revises: 51cbb5017430
Create Date: 2026-12-29 09:00:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

import app.core.database

revision: str = '7a1f3c2b9d10'
down_revision: Union[str, None] = '51cbb5017430'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

OLD_FTS = [
    "DROP TRIGGER IF EXISTS listings_fts_au",
    "DROP TRIGGER IF EXISTS listings_fts_ad",
    "DROP TRIGGER IF EXISTS listings_fts_ai",
    "DROP TABLE IF EXISTS listings_fts",
]

# Hijas antes que padres, para no chocar con las llaves foráneas.
OLD_TABLES = [
    "reports",
    "reviews",
    "sales",
    "messages",
    "offers",
    "conversations",
    "favorites",
    "listing_views",
    "listing_images",
    "listings",
]

FTS_UP = [
    """
    CREATE VIRTUAL TABLE products_fts USING fts5(
        title, description, brand, model,
        content='products', content_rowid='id',
        tokenize = "unicode61 remove_diacritics 2"
    )
    """,
    """
    CREATE TRIGGER products_fts_ai AFTER INSERT ON products BEGIN
        INSERT INTO products_fts(rowid, title, description, brand, model)
        VALUES (new.id, new.title, new.description, new.brand, new.model);
    END
    """,
    """
    CREATE TRIGGER products_fts_ad AFTER DELETE ON products BEGIN
        INSERT INTO products_fts(products_fts, rowid, title, description, brand, model)
        VALUES ('delete', old.id, old.title, old.description, old.brand, old.model);
    END
    """,
    """
    CREATE TRIGGER products_fts_au AFTER UPDATE OF title, description, brand, model ON products
    BEGIN
        INSERT INTO products_fts(products_fts, rowid, title, description, brand, model)
        VALUES ('delete', old.id, old.title, old.description, old.brand, old.model);
        INSERT INTO products_fts(rowid, title, description, brand, model)
        VALUES (new.id, new.title, new.description, new.brand, new.model);
    END
    """,
]


def upgrade() -> None:
    for statement in OLD_FTS:
        op.execute(statement)
    for table in OLD_TABLES:
        op.drop_table(table)

    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.drop_constraint('fk_users_city_id_cities', type_='foreignkey')
        batch_op.drop_column('city_id')
        batch_op.drop_column('show_whatsapp')
        batch_op.drop_column('bio')
        batch_op.drop_column('rating_avg')
        batch_op.drop_column('rating_count')
        batch_op.drop_column('sales_count')

    op.create_table('products',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('category_id', sa.Integer(), nullable=False),
    sa.Column('sku', sa.String(length=40), nullable=True),
    sa.Column('title', sa.String(length=100), nullable=True),
    sa.Column('slug', sa.String(length=120), nullable=False),
    sa.Column('description', sa.Text(), nullable=True),
    sa.Column('brand', sa.String(length=40), nullable=True),
    sa.Column('model', sa.String(length=60), nullable=True),
    sa.Column('year', sa.Integer(), nullable=True),
    sa.Column('condition', sa.Enum('new', 'like_new', 'good', 'fair', 'for_parts', name='condition', native_enum=False, create_constraint=True, length=24), nullable=True),
    sa.Column('functional_status', sa.Enum('working', 'partially_working', 'not_working', name='functionalstatus', native_enum=False, create_constraint=True, length=24), nullable=True),
    sa.Column('fault_description', sa.String(length=500), nullable=True),
    sa.Column('price', sa.Integer(), nullable=True),
    sa.Column('compare_at_price', sa.Integer(), nullable=True),
    sa.Column('price_dropped_at', app.core.database.UTCDateTime(), nullable=True),
    sa.Column('stock', sa.Integer(), nullable=False),
    sa.Column('attributes', sa.JSON(), nullable=False),
    sa.Column('warranty_months', sa.Integer(), nullable=True),
    sa.Column('is_featured', sa.Boolean(), nullable=False),
    sa.Column('status', sa.Enum('draft', 'active', 'archived', name='productstatus', native_enum=False, create_constraint=True, length=24), nullable=False),
    sa.Column('published_at', app.core.database.UTCDateTime(), nullable=True),
    sa.Column('views_count', sa.Integer(), nullable=False),
    sa.Column('favorites_count', sa.Integer(), nullable=False),
    sa.Column('sold_count', sa.Integer(), nullable=False),
    sa.Column('rating_avg', sa.Double(), nullable=False),
    sa.Column('rating_count', sa.Integer(), nullable=False),
    sa.Column('created_at', app.core.database.UTCDateTime(), nullable=False),
    sa.Column('updated_at', app.core.database.UTCDateTime(), nullable=False),
    sa.CheckConstraint('stock >= 0', name=op.f('ck_products_stock_non_negative')),
    sa.ForeignKeyConstraint(['category_id'], ['categories.id'], name=op.f('fk_products_category_id_categories'), ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_products')),
    sa.UniqueConstraint('sku', name=op.f('uq_products_sku'))
    )

    with op.batch_alter_table('products', schema=None) as batch_op:
        batch_op.create_index('ix_products_status_category_published', ['status', 'category_id', 'published_at'], unique=False)
        batch_op.create_index('ix_products_status_featured', ['status', 'is_featured'], unique=False)
        batch_op.create_index('ix_products_status_price', ['status', 'price'], unique=False)
        batch_op.create_index('ix_products_status_published', ['status', 'published_at'], unique=False)

    op.create_table('product_images',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('product_id', sa.Integer(), nullable=False),
    sa.Column('key', sa.String(length=255), nullable=False),
    sa.Column('width', sa.Integer(), nullable=False),
    sa.Column('height', sa.Integer(), nullable=False),
    sa.Column('position', sa.Integer(), nullable=False),
    sa.Column('created_at', app.core.database.UTCDateTime(), nullable=False),
    sa.ForeignKeyConstraint(['product_id'], ['products.id'], name=op.f('fk_product_images_product_id_products'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_product_images'))
    )

    with op.batch_alter_table('product_images', schema=None) as batch_op:
        batch_op.create_index('ix_product_images_product_position', ['product_id', 'position'], unique=False)

    op.create_table('product_views',
    sa.Column('product_id', sa.Integer(), nullable=False),
    sa.Column('viewer_key', sa.String(length=64), nullable=False),
    sa.Column('view_date', sa.Date(), nullable=False),
    sa.ForeignKeyConstraint(['product_id'], ['products.id'], name=op.f('fk_product_views_product_id_products'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('product_id', 'viewer_key', 'view_date', name=op.f('pk_product_views'))
    )

    op.create_table('favorites',
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.Column('product_id', sa.Integer(), nullable=False),
    sa.Column('created_at', app.core.database.UTCDateTime(), nullable=False),
    sa.ForeignKeyConstraint(['product_id'], ['products.id'], name=op.f('fk_favorites_product_id_products'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_favorites_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('user_id', 'product_id', name=op.f('pk_favorites'))
    )

    with op.batch_alter_table('favorites', schema=None) as batch_op:
        batch_op.create_index('ix_favorites_product', ['product_id'], unique=False)

    op.create_table('addresses',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.Column('label', sa.String(length=40), nullable=True),
    sa.Column('recipient_name', sa.String(length=80), nullable=False),
    sa.Column('phone', sa.String(length=20), nullable=False),
    sa.Column('city_id', sa.Integer(), nullable=False),
    sa.Column('address_line', sa.String(length=120), nullable=False),
    sa.Column('address_extra', sa.String(length=80), nullable=True),
    sa.Column('neighborhood', sa.String(length=60), nullable=True),
    sa.Column('notes', sa.String(length=200), nullable=True),
    sa.Column('is_default', sa.Boolean(), nullable=False),
    sa.Column('created_at', app.core.database.UTCDateTime(), nullable=False),
    sa.Column('updated_at', app.core.database.UTCDateTime(), nullable=False),
    sa.ForeignKeyConstraint(['city_id'], ['cities.id'], name=op.f('fk_addresses_city_id_cities'), ondelete='RESTRICT'),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_addresses_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_addresses'))
    )

    with op.batch_alter_table('addresses', schema=None) as batch_op:
        batch_op.create_index('ix_addresses_user', ['user_id'], unique=False)

    op.create_table('shipping_rates',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('city_id', sa.Integer(), nullable=False),
    sa.Column('price', sa.Integer(), nullable=False),
    sa.Column('days_min', sa.Integer(), nullable=False),
    sa.Column('days_max', sa.Integer(), nullable=False),
    sa.Column('is_active', sa.Boolean(), nullable=False),
    sa.Column('created_at', app.core.database.UTCDateTime(), nullable=False),
    sa.Column('updated_at', app.core.database.UTCDateTime(), nullable=False),
    sa.CheckConstraint('days_min >= 0 AND days_max >= days_min', name=op.f('ck_shipping_rates_days_range')),
    sa.CheckConstraint('price >= 0', name=op.f('ck_shipping_rates_price_non_negative')),
    sa.ForeignKeyConstraint(['city_id'], ['cities.id'], name=op.f('fk_shipping_rates_city_id_cities'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_shipping_rates')),
    sa.UniqueConstraint('city_id', name=op.f('uq_shipping_rates_city_id'))
    )

    op.create_table('orders',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('code', sa.String(length=16), nullable=False),
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.Column('status', sa.Enum('pending_payment', 'paid', 'preparing', 'shipped', 'delivered', 'cancelled', name='orderstatus', native_enum=False, create_constraint=True, length=24), nullable=False),
    sa.Column('subtotal', sa.Integer(), nullable=False),
    sa.Column('shipping_cost', sa.Integer(), nullable=False),
    sa.Column('total', sa.Integer(), nullable=False),
    sa.Column('item_count', sa.Integer(), nullable=False),
    sa.Column('recipient_name', sa.String(length=80), nullable=False),
    sa.Column('phone', sa.String(length=20), nullable=False),
    sa.Column('city_id', sa.Integer(), nullable=True),
    sa.Column('city_name', sa.String(length=80), nullable=False),
    sa.Column('department_name', sa.String(length=80), nullable=False),
    sa.Column('address_line', sa.String(length=120), nullable=False),
    sa.Column('address_extra', sa.String(length=80), nullable=True),
    sa.Column('neighborhood', sa.String(length=60), nullable=True),
    sa.Column('address_notes', sa.String(length=200), nullable=True),
    sa.Column('customer_note', sa.String(length=300), nullable=True),
    sa.Column('payment_expires_at', app.core.database.UTCDateTime(), nullable=True),
    sa.Column('paid_at', app.core.database.UTCDateTime(), nullable=True),
    sa.Column('shipped_at', app.core.database.UTCDateTime(), nullable=True),
    sa.Column('delivered_at', app.core.database.UTCDateTime(), nullable=True),
    sa.Column('cancelled_at', app.core.database.UTCDateTime(), nullable=True),
    sa.Column('cancel_reason', sa.String(length=300), nullable=True),
    sa.Column('carrier', sa.String(length=60), nullable=True),
    sa.Column('tracking_number', sa.String(length=60), nullable=True),
    sa.Column('tracking_url', sa.String(length=300), nullable=True),
    sa.Column('needs_review', sa.Boolean(), nullable=False),
    sa.Column('created_at', app.core.database.UTCDateTime(), nullable=False),
    sa.Column('updated_at', app.core.database.UTCDateTime(), nullable=False),
    sa.ForeignKeyConstraint(['city_id'], ['cities.id'], name=op.f('fk_orders_city_id_cities'), ondelete='SET NULL'),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_orders_user_id_users'), ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_orders')),
    sa.UniqueConstraint('code', name=op.f('uq_orders_code'))
    )

    with op.batch_alter_table('orders', schema=None) as batch_op:
        batch_op.create_index('ix_orders_pending_expires', ['payment_expires_at'], unique=False, sqlite_where=sa.text("status = 'pending_payment'"))
        batch_op.create_index('ix_orders_status_created', ['status', 'created_at'], unique=False)
        batch_op.create_index('ix_orders_user_created', ['user_id', 'created_at'], unique=False)

    op.create_table('order_items',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('order_id', sa.Integer(), nullable=False),
    sa.Column('product_id', sa.Integer(), nullable=True),
    sa.Column('title', sa.String(length=100), nullable=False),
    sa.Column('sku', sa.String(length=40), nullable=True),
    sa.Column('image_key', sa.String(length=255), nullable=True),
    sa.Column('condition', sa.String(length=20), nullable=True),
    sa.Column('unit_price', sa.Integer(), nullable=False),
    sa.Column('quantity', sa.Integer(), nullable=False),
    sa.Column('line_total', sa.Integer(), nullable=False),
    sa.CheckConstraint('quantity > 0', name=op.f('ck_order_items_quantity_positive')),
    sa.ForeignKeyConstraint(['order_id'], ['orders.id'], name=op.f('fk_order_items_order_id_orders'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['product_id'], ['products.id'], name=op.f('fk_order_items_product_id_products'), ondelete='SET NULL'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_order_items'))
    )

    with op.batch_alter_table('order_items', schema=None) as batch_op:
        batch_op.create_index('ix_order_items_order', ['order_id'], unique=False)
        batch_op.create_index('ix_order_items_product', ['product_id'], unique=False)

    op.create_table('payments',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('order_id', sa.Integer(), nullable=False),
    sa.Column('provider', sa.Enum('wompi', 'simulated', name='paymentprovider', native_enum=False, create_constraint=True, length=24), nullable=False),
    sa.Column('reference', sa.String(length=40), nullable=False),
    sa.Column('amount', sa.Integer(), nullable=False),
    sa.Column('status', sa.Enum('pending', 'approved', 'declined', 'voided', 'error', name='paymentstatus', native_enum=False, create_constraint=True, length=24), nullable=False),
    sa.Column('provider_transaction_id', sa.String(length=80), nullable=True),
    sa.Column('payment_method', sa.String(length=40), nullable=True),
    sa.Column('raw', sa.JSON(), nullable=False),
    sa.Column('created_at', app.core.database.UTCDateTime(), nullable=False),
    sa.Column('updated_at', app.core.database.UTCDateTime(), nullable=False),
    sa.ForeignKeyConstraint(['order_id'], ['orders.id'], name=op.f('fk_payments_order_id_orders'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_payments')),
    sa.UniqueConstraint('reference', name=op.f('uq_payments_reference'))
    )

    with op.batch_alter_table('payments', schema=None) as batch_op:
        batch_op.create_index('ix_payments_order', ['order_id'], unique=False)

    op.create_table('order_events',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('order_id', sa.Integer(), nullable=False),
    sa.Column('type', sa.String(length=40), nullable=False),
    sa.Column('message', sa.String(length=500), nullable=False),
    sa.Column('visible_to_customer', sa.Boolean(), nullable=False),
    sa.Column('actor_id', sa.Integer(), nullable=True),
    sa.Column('created_at', app.core.database.UTCDateTime(), nullable=False),
    sa.ForeignKeyConstraint(['actor_id'], ['users.id'], name=op.f('fk_order_events_actor_id_users'), ondelete='SET NULL'),
    sa.ForeignKeyConstraint(['order_id'], ['orders.id'], name=op.f('fk_order_events_order_id_orders'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_order_events'))
    )

    with op.batch_alter_table('order_events', schema=None) as batch_op:
        batch_op.create_index('ix_order_events_order', ['order_id', 'id'], unique=False)

    op.create_table('reviews',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('product_id', sa.Integer(), nullable=False),
    sa.Column('order_item_id', sa.Integer(), nullable=False),
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.Column('rating', sa.Integer(), nullable=False),
    sa.Column('comment', sa.String(length=800), nullable=True),
    sa.Column('is_hidden', sa.Boolean(), nullable=False),
    sa.Column('created_at', app.core.database.UTCDateTime(), nullable=False),
    sa.CheckConstraint('rating >= 1 AND rating <= 5', name=op.f('ck_reviews_rating_range')),
    sa.ForeignKeyConstraint(['order_item_id'], ['order_items.id'], name=op.f('fk_reviews_order_item_id_order_items'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['product_id'], ['products.id'], name=op.f('fk_reviews_product_id_products'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_reviews_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_reviews')),
    sa.UniqueConstraint('order_item_id', name=op.f('uq_reviews_order_item_id'))
    )

    with op.batch_alter_table('reviews', schema=None) as batch_op:
        batch_op.create_index('ix_reviews_product_created', ['product_id', 'created_at'], unique=False)

    op.create_table('conversations',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('customer_id', sa.Integer(), nullable=False),
    sa.Column('product_id', sa.Integer(), nullable=True),
    sa.Column('order_id', sa.Integer(), nullable=True),
    sa.Column('subject', sa.String(length=120), nullable=False),
    sa.Column('status', sa.Enum('open', 'closed', name='conversationstatus', native_enum=False, create_constraint=True, length=24), nullable=False),
    sa.Column('last_message_at', app.core.database.UTCDateTime(), nullable=False),
    sa.Column('last_message_preview', sa.String(length=120), nullable=False),
    sa.Column('last_message_from_staff', sa.Boolean(), nullable=False),
    sa.Column('customer_last_read_at', app.core.database.UTCDateTime(), nullable=True),
    sa.Column('staff_last_read_at', app.core.database.UTCDateTime(), nullable=True),
    sa.Column('created_at', app.core.database.UTCDateTime(), nullable=False),
    sa.ForeignKeyConstraint(['customer_id'], ['users.id'], name=op.f('fk_conversations_customer_id_users'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['order_id'], ['orders.id'], name=op.f('fk_conversations_order_id_orders'), ondelete='SET NULL'),
    sa.ForeignKeyConstraint(['product_id'], ['products.id'], name=op.f('fk_conversations_product_id_products'), ondelete='SET NULL'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_conversations'))
    )

    with op.batch_alter_table('conversations', schema=None) as batch_op:
        batch_op.create_index('ix_conversations_customer_last', ['customer_id', 'last_message_at'], unique=False)
        batch_op.create_index('ix_conversations_status_last', ['status', 'last_message_at'], unique=False)

    op.create_table('messages',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('conversation_id', sa.Integer(), nullable=False),
    sa.Column('sender_id', sa.Integer(), nullable=True),
    sa.Column('from_staff', sa.Boolean(), nullable=False),
    sa.Column('body', sa.Text(), nullable=False),
    sa.Column('created_at', app.core.database.UTCDateTime(), nullable=False),
    sa.ForeignKeyConstraint(['conversation_id'], ['conversations.id'], name=op.f('fk_messages_conversation_id_conversations'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['sender_id'], ['users.id'], name=op.f('fk_messages_sender_id_users'), ondelete='SET NULL'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_messages'))
    )

    with op.batch_alter_table('messages', schema=None) as batch_op:
        batch_op.create_index('ix_messages_conversation_id', ['conversation_id', 'id'], unique=False)

    for statement in FTS_UP:
        op.execute(statement)


def downgrade() -> None:
    raise NotImplementedError(
        "La migración a tienda en línea no se puede revertir: borra las tablas del marketplace."
    )
