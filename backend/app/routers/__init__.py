"""API 路由聚合。"""
from fastapi import APIRouter

from . import archives, auth, clipboard, ideas, links, memos, resources, reviews, tags_search, tasks

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(tasks.router)
api_router.include_router(memos.router)
api_router.include_router(ideas.router)
api_router.include_router(clipboard.router)
api_router.include_router(reviews.router)
api_router.include_router(resources.router)
api_router.include_router(links.router)
api_router.include_router(archives.router)
api_router.include_router(tags_search.tags_router)
api_router.include_router(tags_search.search_router)

__all__ = ["api_router"]
