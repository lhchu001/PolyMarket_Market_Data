from .main import app
from .market_data import router

app.include_router(router)