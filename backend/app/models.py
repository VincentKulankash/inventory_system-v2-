from flask_login import UserMixin

from app.extensions import db

# USER MODEL
# Stores the administrator account used to access the system.
# UserMixin provides Flask-Login authentication functionality.

class User(UserMixin, db.Model):
    __tablename__ = "users"

    # Primary key uniquely identifying each user
    user_id = db.Column(db.Integer, primary_key=True)

    # Login credentials
    email = db.Column(db.String(255), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)

    email_verified_at = db.Column(db.DateTime(timezone=True), nullable=True)

    recovery_email = db.Column(db.String(255), nullable=True)
    recovery_email_verified_at = db.Column(
        db.DateTime(timezone=True),
        nullable=True
    )

    # Google Authenticator configuration
    # The TOTP secret will be encrypted before being stored.
    totp_secret = db.Column(db.String(255), nullable=True)
    totp_enabled_at = db.Column(
        db.DateTime(timezone=True),
        nullable=True
    )

    setup_completed_at = db.Column(
        db.DateTime(timezone=True),
        nullable=True
    )

    # Date and time the account was created
    created_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        server_default=db.func.now()

    )
    # One user can have multiple email verification codes
    verification_codes = db.relationship(
        "EmailVerificationCode",
        back_populates="user",
        passive_deletes="all"
    )

    # Flask-Login expects a user ID as a string.
    # We override the default because our primary key is user_id, not id.
    def get_id(self):
        return str(self.user_id)

    def is_setup_complete(self) -> bool:
        """Return True only when primary/recovery emails, TOTP, and setup are complete."""
        return bool(
            self.email_verified_at
            and self.recovery_email
            and self.recovery_email_verified_at
            and self.totp_secret
            and self.totp_enabled_at
            and self.setup_completed_at
        )

    __table_args__ = (
        db.CheckConstraint(
        "email LIKE '%@%.__%'",
        name="check_user_email_format"
        ),
    )

class EmailVerificationCode(db.Model):
    __tablename__="email_verification_codes"

    code_id = db.Column(db.Integer, primary_key=True)

    user_id = db.Column(
        db.Integer,
        db.ForeignKey(
            "users.user_id",
            ondelete="CASCADE"
        ),
        nullable=False
    )
    # HMAC-SHA256 digest of the verification code
    code_digest = db.Column(db.String(64), nullable=False)

    # Identifies why the code was generated
    purpose = db.Column(db.String(40), nullable=False)

    # Email address to which the code was sent
    sent_to = db.Column(db.String(255), nullable=False)

    # Code expiry timestamp
    expires_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False
    )

    # Number of incorrect verification attempts
    attempts = db.Column(
        db.Integer,
        nullable=False,
        default=0
    )

    # Records whether the code has already been used
    consumed_at = db.Column(
        db.DateTime(timezone=True),
        nullable=True
    )

    # Code creation timestamp
    created_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        server_default=db.func.now()
    )

    # Relationship to the administrator
    user = db.relationship(
        "User",
        back_populates="verification_codes"
    )

    # Database-level validation rules
    __table_args__ = (
        db.CheckConstraint(
            "purpose IN ('verify_primary_email', "
            "'verify_recovery_email', 'account_recovery')",
            name="ck_email_code_purpose"
        ),
        db.CheckConstraint(
            "attempts >= 0",
            name="ck_email_code_attempts"
        ),
    )
    
# CATEGORY MODEL
# Stores product categories separately from product records.
# A category can contain multiple products.

class Category(db.Model):
    __tablename__ = "categories"

    # Primary key
    category_id = db.Column(db.Integer, primary_key=True)

    # Category name must be unique
    name = db.Column(db.String(50), unique=True, nullable=False)

    # Date and time the category was created
    created_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        server_default=db.func.now()
    )

    # One category can have many products
    products = db.relationship(
        "Product",
        back_populates="category",
        passive_deletes="all"
    )


# PRODUCT MODEL
# Stores the main information about each inventory product.
# Products may have variants or may be sold without variants.

class Product(db.Model):
    __tablename__ = "products"

    # Primary key
    product_id = db.Column(db.Integer, primary_key=True)

    # Basic product information
    product_name = db.Column(db.String(120), nullable=False)
    description = db.Column(db.Text, nullable=True)

    # Foreign key linking the product to its category.
    # RESTRICT prevents deleting a category that has products.
    category_id = db.Column(
        db.Integer,
        db.ForeignKey(
            "categories.category_id",
            ondelete="RESTRICT"
        ),
        nullable=False
    )

    # Base product prices.
    # These are used for products without variants.
    selling_price = db.Column(db.Numeric(12, 2), nullable=False)
    buying_price = db.Column(db.Numeric(12, 2), nullable=False)

    # Stock information.
    # For products with variants, actual stock is maintained
    # by the variants and parent stock is derived in the backend.
    quantity_in_stock = db.Column(
        db.Integer,
        nullable=False,
        default=0
    )

    low_stock_threshold = db.Column(
        db.Integer,
        nullable=False,
        default=5
    )

    # Optional product image path or URL
    image_path = db.Column(db.String(500), nullable=True)

    # Allows products to be discontinued without deleting history
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    # Creation timestamp
    created_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        server_default=db.func.now()
    )

    # Automatically updated when the product record changes
    updated_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        server_default=db.func.now(),
        onupdate=db.func.now()
    )

    # Relationship to the category this product belongs to
    category = db.relationship(
        "Category",
        back_populates="products"
    )

    # One product can have multiple variants
    variants = db.relationship(
        "ProductVariant",
        back_populates="product",
        passive_deletes="all"
    )

    # Database-level validation rules
    __table_args__ = (
        db.CheckConstraint(
            "selling_price >= 0",
            name="ck_product_selling_price"
        ),
        db.CheckConstraint(
            "buying_price >= 0",
            name="ck_product_buying_price"
        ),
        db.CheckConstraint(
            "quantity_in_stock >= 0",
            name="ck_product_stock"
        ),
        db.CheckConstraint(
            "low_stock_threshold >= 0",
            name="ck_product_low_stock"
        ),
    )


# PRODUCT VARIANT MODEL
# Stores variations of a product such as size, colour or material.
# Each variant has its own prices and stock quantity.

class ProductVariant(db.Model):
    __tablename__ = "product_variants"

    # Primary key
    variant_id = db.Column(db.Integer, primary_key=True)

    # Foreign key linking the variant to its parent product.
    # RESTRICT prevents deleting a product with existing variants.
    product_id = db.Column(
        db.Integer,
        db.ForeignKey(
            "products.product_id",
            ondelete="RESTRICT"
        ),
        nullable=False
    )

    # Variant attributes
    size = db.Column(db.String(50), nullable=True)
    color = db.Column(db.String(50), nullable=True)
    material = db.Column(db.String(80), nullable=True)

    # Each variant can have different selling and buying prices
    selling_price = db.Column(db.Numeric(12, 2), nullable=False)
    buying_price = db.Column(db.Numeric(12, 2), nullable=False)

    # Actual stock held by this variant
    quantity_in_stock = db.Column(
        db.Integer,
        nullable=False,
        default=0
    )

    # Stock warning threshold for this variant
    low_stock_threshold = db.Column(
        db.Integer,
        nullable=False,
        default=5
    )

    # Allows a variant to be discontinued without deleting it
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    # Creation timestamp
    created_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        server_default=db.func.now()
    )

    # Relationship to the parent product
    product = db.relationship(
        "Product",
        back_populates="variants"
    )

    # Database-level validation rules
    __table_args__ = (
        db.UniqueConstraint(
            "product_id",
            "size",
            "color",
            "material",
            name="uq_product_variant_combination",
            postgresql_nulls_not_distinct=True
        ),

        db.CheckConstraint(
            "selling_price >= 0",
            name="ck_variant_selling_price"
        ),
        db.CheckConstraint(
            "buying_price >= 0",
            name="ck_variant_buying_price"
        ),
        db.CheckConstraint(
            "quantity_in_stock >= 0",
            name="ck_variant_stock"
        ),
        db.CheckConstraint(
            "low_stock_threshold >= 0",
            name="ck_variant_low_stock"
        ),
    )


# PAYMENT METHOD MODEL
# Stores the available ways customers can pay.
# Examples: Cash, M-Pesa, Bank.
# One payment method can have multiple Paybill records.

class PaymentMethod(db.Model):
    __tablename__ = "payment_methods"

    # Primary key
    payment_method_id = db.Column(
        db.Integer,
        primary_key=True
    )

    # Payment method name must be unique
    method_name = db.Column(
        db.String(50),
        unique=True,
        nullable=False
    )

    # One payment method can have many Paybills
    paybills = db.relationship(
        "Paybill",
        back_populates="payment_method",
        passive_deletes="all"
    )


# PAYBILL MODEL
# Stores payment numbers associated with payment methods.
# A payment method such as M-Pesa can have multiple Paybills.
# Cash does not need a Paybill record.

class Paybill(db.Model):
    __tablename__ = "paybills"

    # Primary key
    paybill_id = db.Column(db.Integer, primary_key=True)

    # Friendly name for the Paybill
    paybill_name = db.Column(db.String(100), nullable=False)

    # Payment number stored as text to preserve leading zeros
    paybill_number = db.Column(db.String(30), nullable=False)

    # Foreign key linking this Paybill to its payment method.
    # RESTRICT prevents deleting a payment method with Paybills.
    payment_method_id = db.Column(
        db.Integer,
        db.ForeignKey(
            "payment_methods.payment_method_id",
            ondelete="RESTRICT"
        ),
        nullable=False
    )

    # Relationship to the associated payment method
    payment_method = db.relationship(
        "PaymentMethod",
        back_populates="paybills"
    )


# SALE MODEL
# Stores the overall checkout transaction.
# A single sale can contain multiple sale items.
# Totals are calculated by the backend during checkout
# and stored here for convenient reporting and retrieval.

class Sale(db.Model):
    __tablename__ = "sales"

    # Primary key identifying the transaction
    sale_id = db.Column(db.Integer, primary_key=True)

    # Foreign key identifying how the customer paid
    payment_method_id = db.Column(
        db.Integer,
        db.ForeignKey(
            "payment_methods.payment_method_id",
            ondelete="RESTRICT"
        ),
        nullable=False
    )

    # Optional Paybill used for this transaction.
    # NULL is allowed for payment methods such as Cash.
    paybill_id = db.Column(
        db.Integer,
        db.ForeignKey(
            "paybills.paybill_id",
            ondelete="RESTRICT"
        ),
        nullable=True
    )

    # Total revenue generated by this transaction
    total_amount = db.Column(
        db.Numeric(12, 2),
        nullable=False
    )

    # Total buying cost of all items in this transaction
    total_cost = db.Column(
        db.Numeric(12, 2),
        nullable=False
    )

    # Date and time the sale was recorded
    created_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        server_default=db.func.now()
    )

    # Relationship to the selected payment method
    payment_method = db.relationship("PaymentMethod")

    # Relationship to the selected Paybill
    paybill = db.relationship("Paybill")

    # One sale can contain many individual sale items
    sale_items = db.relationship(
        "SaleItem",
        back_populates="sale",
        passive_deletes="all"
    )

    # Database-level validation rules
    __table_args__ = (
        db.CheckConstraint(
            "total_amount >= 0",
            name="ck_sale_total_amount"
        ),
        db.CheckConstraint(
            "total_cost >= 0",
            name="ck_sale_total_cost"
        ),
    )


# SALE ITEM MODEL
# Stores each individual product or variant sold in a sale.
# Historical prices are saved so that old transactions
# retain their original buying and selling prices.

class SaleItem(db.Model):
    __tablename__ = "sale_items"

    # Primary key identifying this sale line
    sale_item_id = db.Column(
        db.Integer,
        primary_key=True
    )

    # Foreign key linking this item to its sale transaction
    sale_id = db.Column(
        db.Integer,
        db.ForeignKey(
            "sales.sale_id",
            ondelete="RESTRICT"
        ),
        nullable=False
    )

    # Foreign key identifying the main product sold
    product_id = db.Column(
        db.Integer,
        db.ForeignKey(
            "products.product_id",
            ondelete="RESTRICT"
        ),
        nullable=False
    )

    # Optional foreign key identifying the specific variant.
    # NULL means the product was sold without a variant.
    variant_id = db.Column(
        db.Integer,
        db.ForeignKey(
            "product_variants.variant_id",
            ondelete="RESTRICT"
        ),
        nullable=True
    )

    # Number of units sold
    quantity_sold = db.Column(
        db.Integer,
        nullable=False
    )

    # Selling price per unit at the time of sale
    selling_price_at_sale = db.Column(
        db.Numeric(12, 2),
        nullable=False
    )

    # Buying cost per unit at the time of sale
    buying_price_at_sale = db.Column(
        db.Numeric(12, 2),
        nullable=False
    )

    # Relationship to the parent sale
    sale = db.relationship(
        "Sale",
        back_populates="sale_items"
    )

    # Relationship to the product sold
    product = db.relationship("Product")

    # Relationship to the variant sold, if applicable
    variant = db.relationship("ProductVariant")

    # Database-level validation rules
    __table_args__ = (
        db.CheckConstraint(
            "quantity_sold > 0",
            name="ck_sale_item_quantity"
        ),
        db.CheckConstraint(
            "selling_price_at_sale >= 0",
            name="ck_sale_item_selling_price"
        ),
        db.CheckConstraint(
            "buying_price_at_sale >= 0",
            name="ck_sale_item_buying_price"
        ),
    )
