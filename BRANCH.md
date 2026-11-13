# CRUD Dynamic Table

 A simple frontend table dynamically generated from a Pydantic model definition.
 The changes below are relative to `crud-base` branch.

## Backend

#### [backend/app/features/items/item_model.py](backend/app/features/items/item_model.py)

Add `TableConfig` and title to fields.

```diff
 from datetime import UTC, datetime
+from typing import ClassVar
 from uuid import UUID, uuid4
 
+from ampf.dynamic_cruds import TableConfig
 from pydantic import BaseModel, Field
 
 
 class ItemHeader(BaseModel):
+    __table_config__: ClassVar[TableConfig] = TableConfig(
+        title="Items 2",
+        css_class="table-width-sm",
+        hidden_columns=("id",),
+        record_label="Item",
+        record_title_template="{{title}}",
+        actions=[],
+    )
+
     id: UUID = Field(default_factory=uuid4)
-    title: str
-    created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
-    updated_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
+    title: str = Field(title="Title")
+    created_at: datetime = Field(default_factory=lambda: datetime.now(UTC), title="Created at")
+    updated_at: datetime = Field(default_factory=lambda: datetime.now(UTC), title="Updated at")
 
 
 class ItemCreate(BaseModel):
 ```

#### [backend/app/features/items/item_service.py](backend/app/features/items/item_service.py)

```diff
 import logging
 
 from ampf.base import BaseAsyncCollectionStorage
-from ampf.cruds import CRUDService
 from ampf.dependency import DependencyRegistry
+from ampf.dynamic_cruds.dynamic_crud_service import DynamicCRUDService
 from features.items.item_model import Item, ItemCreate, ItemHeader, ItemUpdate
 
 _log = logging.getLogger(__name__)
 
 
 @DependencyRegistry.register_class
-class ItemService(CRUDService):
+class ItemService(DynamicCRUDService):
     def __init__(self, storage: BaseAsyncCollectionStorage[Item]) -> None:
         super().__init__(storage, Item, ItemHeader, ItemCreate, ItemUpdate)
```

#### [backend/app/routers/items2.py](backend/app/routers/items2.py)

Add table definition and endpoint.

```diff
+@router.get("/definitions/table", response_model_exclude_none=True)
+def get_definition_table(dc: DependencyContainerDep) -> TableDefinition:
+    from features.items.item_service import ItemService
+
+    service = dc.get(ItemService)
+    return service.get_table_definition()
```

## Frontend

### Install mustache

This library parses templates received from backend.

```bash
npm install mustache
npm install -D @types/mustache
```

### Add service & component

- [frontend/src/app/shared/dynamic-table-client-side/table-definition.service.ts](frontend/src/app/shared/dynamic-table-client-side/table-definition.service.ts)
- [frontend/src/app/shared/dynamic-table-client-side/dynamic-table-client-side.ts](frontend/src/app/shared/dynamic-table-client-side/dynamic-table-client-side.ts)
- [frontend/src/app/shared/dynamic-table-client-side/dynamic-table-client-side.html](frontend/src/app/shared/dynamic-table-client-side/dynamic-table-client-side.html)
- [frontend/src/app/core/main-layout/main-layout.ts](frontend/src/app/core/main-layout/main-layout.ts)
- [frontend/src/app/core/main-layout/main-layout.html](frontend/src/app/core/main-layout/main-layout.html)

#### frontend/src/app/app.routes.ts

```diff
-import { Routes } from '@angular/router';
+import { ResolveFn, Routes } from '@angular/router';
 import { authGuard } from './core/auth/auth.guard';
+import { MainLayout } from './core/main-layout/main-layout';
+
+
+const crudTitle: ResolveFn<string> = route => {
+    const name = route.paramMap.get('crudName') ?? 'Items';
+    const label = name
+        .replace(/[-_]/g, ' ')
+        .replace(/\b\w/g, char => char.toUpperCase());
+
+    const recordId = route.paramMap.get('recordId');
+
+    if (!recordId) return label;
+    return recordId === '__NEW__' ? `New ${label}` : `Edit ${label}`;
+};
 
 export const routes: Routes = [
     { path: '', redirectTo: 'home', pathMatch: 'full' },
```

```diff
         path: 'items/:itemId', title: "Edit item", canActivate: [authGuard], data: { roles: ['user'] },
         loadComponent: () => import('./features/items/item-edit/item-edit').then(m => m.ItemEdit)
     },
+    {
+        path: ':crudName', component: MainLayout, children: [
+            { path: '', title: crudTitle, loadComponent: () => import('./shared/dynamic-table-client-side/dynamic-table-client-side').then(m => m.DynamicTableClientSide) }
+        ]
+    },
+
 ];
```

### Extra styles

#### [frontend/src/styles/tables.scss](frontend/src/styles/tables.scss)

Styles which can be set for tables.

```diff
+// table-width-sm      40rem (~640 px)     2–3 small columns
+// table-width-md      56rem (~896 px)     3–5 columns
+// table-width-lg      72rem (~1152 px)    5–7 columns
+
+.table-width-sm,
+.table-width-md,
+.table-width-lg {
+    width: 100%;
+    margin-inline: auto;
+    min-width: 0;
+    box-sizing: border-box;
+}
+
+.table-width-sm {
+    max-width: 40rem;
+}
+
+.table-width-md {
+    max-width: 56rem;
+}
+
+.table-width-lg {
+    max-width: 72rem;
+}
```

#### [frontend/src/styles/layouts.scss](frontend/src/styles/layouts.scss)

Proper table height when it is inside the main-layout.

```diff
.full-screen-container {
    height: calc(100dvh - env(safe-area-inset-bottom));
     margin: 0px;
     display: flex;
     flex-direction: column;
+
+    .full-screen-container {
+        height: 100%;
+        width: 100%;
+        box-sizing: border-box;
+    }
 }
 
 .main-content {
```
