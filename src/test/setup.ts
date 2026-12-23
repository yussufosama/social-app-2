// Test settings. Imported first, so env.service reads these values.
process.env.MONGO_URI = process.env.TEST_MONGO_URI ?? "mongodb://127.0.0.1:27017/social_app_test"
process.env.REDIS_URL = process.env.TEST_REDIS_URL ?? "redis://127.0.0.1:6379"
process.env.SALT_ROUNDS = "4"
process.env.ACCESS_SECRET = "a".repeat(40)
process.env.REFRESH_SECRET = "b".repeat(40)
process.env.EMAIL_USER = ""
process.env.EMAIL_PASS = ""
process.env.GOOGLE_CLIENT_ID = ""
