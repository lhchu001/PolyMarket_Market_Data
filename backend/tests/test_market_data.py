import unittest
from decimal import Decimal

from app.gamma import decimal_value, json_list
from app.market_data import normalize_levels
from app.polymarket import PolymarketStream


class ParsingTests(unittest.TestCase):
    def test_json_encoded_list(self):
        self.assertEqual(json_list('["Yes", "No"]'), ["Yes", "No"])

    def test_existing_list(self):
        self.assertEqual(json_list(["Yes", "No"]), ["Yes", "No"])

    def test_invalid_json_list(self):
        self.assertEqual(json_list("not-json"), [])
        self.assertEqual(json_list(None), [])
        self.assertEqual(json_list('{"name": "Yes"}'), [])

    def test_decimal_zero(self):
        self.assertEqual(decimal_value("0"), Decimal("0"))

    def test_invalid_decimal(self):
        for value in (None, "", "invalid", "NaN", "Infinity"):
            with self.subTest(value=value):
                self.assertIsNone(decimal_value(value))


class OrderBookTests(unittest.TestCase):
    def test_aggregate_and_sort_bids(self):
        levels = normalize_levels(
            [
                {"price": "0.20", "size": "2"},
                {"price": "0.30", "size": "1"},
                {"price": "0.20", "size": "3"},
            ],
            descending=True,
        )

        self.assertEqual(
            levels,
            [
                {"price": "0.30", "size": "1"},
                {"price": "0.20", "size": "5"},
            ],
        )

    def test_sort_asks(self):
        levels = normalize_levels(
            [
                {"price": "0.40", "size": "2"},
                {"price": "0.35", "size": "3"},
            ],
            descending=False,
        )

        self.assertEqual(
            [Decimal(level["price"]) for level in levels],
            [Decimal("0.35"), Decimal("0.40")],
        )

    def test_filter_invalid_and_zero_size_levels(self):
        levels = normalize_levels(
            [
                {"price": "0.20", "size": "0"},
                {"price": "1.10", "size": "5"},
                {"price": "NaN", "size": "5"},
                {"price": "0.25", "size": "-2"},
                {"price": "0", "size": "4"},
                {"price": "0.30", "size": "2"},
            ],
            descending=False,
        )

        self.assertEqual(
            levels,
            [
                {"price": "0", "size": "4"},
                {"price": "0.30", "size": "2"},
            ],
        )


class QuoteStreamTests(unittest.TestCase):
    def setUp(self):
        self.stream = PolymarketStream(["123"])

    def test_batch_book_message(self):
        self.stream.handle(
            [
                {
                    "event_type": "book",
                    "asset_id": "123",
                    "timestamp": "1000",
                    "bids": [
                        {"price": "0.18", "size": "10"},
                        {"price": "0.19", "size": "5"},
                    ],
                    "asks": [
                        {"price": "0.22", "size": "10"},
                        {"price": "0.20", "size": "5"},
                    ],
                }
            ]
        )

        quote = self.stream.quotes["123"]

        self.assertEqual(quote.best_bid, Decimal("0.19"))
        self.assertEqual(quote.best_ask, Decimal("0.20"))
        self.assertEqual(quote.updated_at, 1000)

    def test_zero_price_is_preserved(self):
        self.stream.handle(
            {
                "event_type": "price_change",
                "timestamp": "2000",
                "price_changes": [
                    {
                        "asset_id": "123",
                        "best_bid": "0",
                        "best_ask": "0.01",
                    }
                ],
            }
        )

        self.assertEqual(
            self.stream.quotes["123"].best_bid,
            Decimal("0"),
        )

    def test_trade_update(self):
        self.stream.handle(
            {
                "event_type": "last_trade_price",
                "asset_id": "123",
                "price": "0.20",
                "timestamp": "3000",
            }
        )

        quote = self.stream.quotes["123"]

        self.assertEqual(quote.last_price, Decimal("0.20"))
        self.assertEqual(quote.updated_at, 3000)

    def test_unsubscribed_asset_is_ignored(self):
        self.stream.handle(
            {
                "event_type": "last_trade_price",
                "asset_id": "999",
                "price": "0.50",
                "timestamp": "3000",
            }
        )

        self.assertNotIn("999", self.stream.quotes)
        self.assertIsNone(self.stream.quotes["123"].last_price)


if __name__ == "__main__":
    unittest.main()