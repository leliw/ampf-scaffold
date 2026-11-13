import logging

from ampf.base import BaseAsyncCollectionStorage
from ampf.dependency import DependencyRegistry
from ampf.dynamic_cruds.dynamic_crud_service import DynamicCRUDService
from features.items.item_model import Item, ItemCreate, ItemHeader, ItemUpdate

_log = logging.getLogger(__name__)


@DependencyRegistry.register_class
class ItemService(DynamicCRUDService):
    def __init__(self, storage: BaseAsyncCollectionStorage[Item]) -> None:
        super().__init__(storage, Item, ItemHeader, ItemCreate, ItemUpdate)
