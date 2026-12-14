CREATE TABLE "sales_targets" (
 "ownerId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "month" TEXT NOT NULL CHECK ("month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
 "amount" DECIMAL(14,2) NOT NULL CHECK ("amount" > 0),
 "deals" INTEGER NOT NULL CHECK ("deals" > 0),
 PRIMARY KEY ("ownerId","month")
);
