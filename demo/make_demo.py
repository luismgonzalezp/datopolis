"""Builds demo/shop.db: an invented shop with errors planted on purpose. No real data."""
import random
import sqlite3
import sys
from pathlib import Path

PLANTED = {("orphan", "orders", "customer_id"): 37, ("orphan", "shipments", "order_id"): 12,
           ("dupkey", "invoices", "invoice_id"): 5, ("total", "orders", "total"): 23,
           ("duprow", "payments", "payment_id"): 9, ("empty", "customers", "phone"): None}


def build(path):
    r = random.Random(42)
    path.unlink(missing_ok=True)
    db = sqlite3.connect(path)
    db.executescript("""
    CREATE TABLE categories(category_id INTEGER PRIMARY KEY, name TEXT, vat INTEGER);
    CREATE TABLE suppliers(supplier_id INTEGER PRIMARY KEY, name TEXT, country TEXT, rating INTEGER);
    CREATE TABLE products(product_id INTEGER PRIMARY KEY, category_id INTEGER REFERENCES categories, supplier_id INTEGER REFERENCES suppliers,
      name TEXT, price REAL, stock INTEGER, weight REAL);
    CREATE TABLE stores(store_id INTEGER PRIMARY KEY, city TEXT, opened TEXT);
    CREATE TABLE employees(employee_id INTEGER PRIMARY KEY, store_id INTEGER REFERENCES stores, name TEXT, role TEXT, hired TEXT);
    CREATE TABLE customers(customer_id INTEGER PRIMARY KEY, name TEXT, email TEXT, phone TEXT, city TEXT, signup TEXT, segment TEXT);
    CREATE TABLE orders(order_id INTEGER PRIMARY KEY, customer_id INTEGER REFERENCES customers, employee_id INTEGER REFERENCES employees,
      date TEXT, status TEXT, total REAL);
    CREATE TABLE order_lines(line_id INTEGER PRIMARY KEY, order_id INTEGER REFERENCES orders, product_id INTEGER REFERENCES products,
      quantity INTEGER, price REAL, line_total REAL);
    CREATE TABLE invoices(invoice_id TEXT, order_id INTEGER, issued TEXT, due TEXT, status TEXT);
    CREATE TABLE payments(payment_id INTEGER PRIMARY KEY, order_id INTEGER REFERENCES orders, paid_at TEXT, method TEXT, amount_paid REAL);
    CREATE TABLE shipments(shipment_id INTEGER PRIMARY KEY, order_id INTEGER REFERENCES orders, carrier TEXT, sent TEXT, tracking TEXT);
    CREATE TABLE reviews(review_id INTEGER PRIMARY KEY, product_id INTEGER REFERENCES products, customer_id INTEGER REFERENCES customers,
      stars INTEGER, comment TEXT, date TEXT);
    """)

    def day():
        return f"2026-{r.randint(1, 12):02d}-{r.randint(1, 28):02d}"

    def ins(t, rows):
        db.executemany(f"INSERT INTO {t} VALUES ({','.join('?' * len(rows[0]))})", rows)

    cities = [f"City {i}" for i in range(1, 41)]
    ins("categories", [(i, f"Category {i}", r.choice([4, 10, 21])) for i in range(1, 13)])
    ins("suppliers", [(i, f"Supplier {i}", r.choice("ES PT FR IT DE".split()), r.randint(1, 5)) for i in range(1, 41)])
    price = {i: round(r.uniform(2, 180), 2) for i in range(1, 401)}
    ins("products", [(i, r.randint(1, 12), r.randint(1, 40), f"Product {i}", price[i], r.randint(0, 300), round(r.uniform(.1, 9), 1)) for i in price])
    ins("stores", [(i, cities[i], day()) for i in range(1, 9)])
    ins("employees", [(i, r.randint(1, 8), f"Employee {i}", r.choice(["sales", "manager", "warehouse"]), day()) for i in range(1, 61)])
    ins("customers", [(i, f"Customer {i}", f"customer{i}@example.com", f"600{i:06d}" if r.random() < .22 else None,
                       r.choice(cities), day(), r.choice(["home", "business", "vip"])) for i in range(1, 2501)])
    n, lines, totals = 9000, [], {}
    for o in range(1, n + 1):
        for p in r.sample(range(1, 401), r.randint(1, 4)):
            k = r.randint(1, 5)
            lines.append((len(lines) + 1, o, p, k, price[p], round(price[p] * k, 2)))
            totals[o] = round(totals.get(o, 0) + lines[-1][5], 2)
    ghosts, off = set(r.sample(range(1, n + 1), 37)), set(r.sample(range(1, n + 1), 23))
    ins("orders", [(o, 90000 + o if o in ghosts else r.randint(1, 2500), r.randint(1, 60), day(),
                    r.choice(["paid", "sent", "returned", "pending"]), round(totals[o] + (10 if o in off else 0), 2)) for o in totals])
    ins("order_lines", lines)
    inv = [[f"F26-{o:05d}", o, day(), day(), r.choice(["open", "closed"])] for o in range(1, 7001)]
    for i in range(5):
        inv[1000 * (i + 1)][0] = inv[1000 * (i + 1) - 1][0]
    ins("invoices", inv)
    pays = [(o, o, day(), r.choice(["card", "transfer", "cash"]), totals[o]) for o in range(1, 6501)]
    pays += [(7000 + i, *pays[700 * i][1:]) for i in range(1, 10)]
    ins("payments", pays)
    ins("shipments", [(i, 70000 + i if i % 400 == 0 and i <= 4800 else i, r.choice(["North", "Fast", "Blue"]), day(), f"TRK{i:07d}") for i in range(1, 5201)])
    ins("reviews", [(i, r.randint(1, 400), r.randint(1, 2500), r.randint(1, 5), f"Comment {i}", day()) for i in range(1, 1801)])
    db.commit()
    db.close()


if __name__ == "__main__":
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).with_name("shop.db")
    build(out)
    print(out)
