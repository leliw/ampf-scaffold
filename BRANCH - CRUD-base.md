# Branch - CRUD - base

Simple CRUD feature.

Changes are relative to [users-&-auth](https://github.com/leliw/ampf-scaffold/tree/users-%26-auth) branch [doc](./BRANCH%20%20-%20Users&auth.md).

## Backend

### Application

- [`backend/app/features/items/item_model.py`](backend/app/features/items/item_model.py)
- [`backend/app/features/items/item_service.py`](backend/app/features/items/item_service.py)
- [`backend/app/routers/items.py`](backend/app/routers/items.py)

#### `backend/app/dependencies.py`

```diff
 class Authorize:
             raise InsufficientPermissionsError()
 
 
-async def get_dependency_container(background_tasks: BackgroundTasks, token_payload: TokenPayloadDep):
+async def get_dependency_container(background_tasks: BackgroundTasks, token_payload: OptionalTokenPayloadDep):
     with DependencyRegistry.scope() as container:
         container.add(background_tasks)
         if token_payload:
```

#### `backend/app/main.py`

```diff
 from dependencies import lifespan
 from fastapi import FastAPI, HTTPException, Request
 from fastapi.responses import JSONResponse
 from log_config import setup_logging
-from routers import auth, config, users
+from routers import auth, config, items, users
 from version import __version__
 
 _log = logging.getLogger(__name__)
```

```diff
 app = FastAPI(
 app.include_router(auth.router, prefix="/api")
 app.include_router(config.router, prefix="/api/config")
 app.include_router(users.router, prefix="/api/users")
+app.include_router(items.router, prefix="/api/items")
 
 @app.get("/api/ping")
 async def ping() -> None:
```

#### `backend/app/storage_def.py`

```diff
 from ampf.base import BaseAsyncCollectionStorage, BaseAsyncFactory, CollectionDe
 from ampf.dependency import DependencyRegistry
 from core.feature_flags import FeatureFlags
 from core.users.user_model import UserInDB
+from features.items.item_model import Item
 
 # fmt: off
 STORAGE_DEF: list[CollectionDef] = [
     CollectionDef("users", UserInDB, "username", subcollections=[
-    ])
+    ]),
+    CollectionDef("items", Item)
 ]
 # fmt: on
 
```

#### `backend/tests/integration/conftest.py`

```diff
 from pathlib import Path
 import main
 import pytest
 from ampf.auth import DefaultUser
+from ampf.base import BaseAsyncFactory
 from ampf.testing import ApiTestClient
 from core.app_config import AppConfig
 from dependencies import lifespan
@@ -34,3 +35,6 @@ def client(config: AppConfig):
     app.router.lifespan_context = lifespan(config)
     with ApiTestClient(app) as client:
         yield client
+        # Clean up
+        factory: BaseAsyncFactory = app.state.app_state.factory
+        factory.get_sync_factory().get_collection("items").drop()
```

### Tests

- [`backend/tests/integration/test_items.py`](backend/tests/integration/test_items.py)
- [`backend/tests/unit/routers/test_items.py`](backend/tests/unit/routers/test_items.py)

## Frontend

- [`frontend/src/app/features/items/item-edit/item-edit.html`](frontend/src/app/features/items/item-edit/item-edit.html)
- [`frontend/src/app/features/items/item-edit/item-edit.ts`](frontend/src/app/features/items/item-edit/item-edit.ts)

- [`frontend/src/app/features/items/item-table/item-table.html`](frontend/src/app/features/items/item-table/item-table.html)
- [`frontend/src/app/features/items/item-table/item-table.ts`](frontend/src/app/features/items/item-table/item-table.ts)

- [`frontend/src/app/features/items/item.service.ts`](frontend/src/app/features/items/item.service.ts)

- [`frontend/src/app/shared/utils/signal-form.util.ts`](frontend/src/app/shared/utils/signal-form.util.ts)

#### `frontend/src/app/app.routes.ts`

```diff
  export const routes: Routes = [
         path: 'home', title: "AMPF Scaffold", canActivate: [authGuard],
         loadComponent: () => import('./core/home/home').then(m => m.Home)
     },
+    {
+        path: 'items', title: "Items", canActivate: [authGuard], data: { roles: ['user'] },
+        loadComponent: () => import('./features/items/item-table/item-table').then(m => m.ItemTable)
+    },
+    {
+        path: 'items/:itemId', title: "Edit item", canActivate: [authGuard], data: { roles: ['user'] },
+        loadComponent: () => import('./features/items/item-edit/item-edit').then(m => m.ItemEdit)
+    },
 ];
```

#### `frontend/src/app/core/navigation-bar/navigation-bar.html`

```diff

             <span matListItemTitle>Home</span>
         </a>
         }
+        <a mat-list-item routerLink="/items">
+            <mat-icon matListItemIcon>category</mat-icon>
+            <span matListItemTitle>Items</span>
+        </a>
+
         <a mat-list-item [matMenuTriggerFor]="menu">
             <mat-icon matListItemIcon>account_circle</mat-icon>
             <span matListItemTitle>You</span>
```

#### `frontend/src/app/app.routes.ts`

```diff
  export const routes: Routes = [
         path: 'home', title: "AMPF Scaffold", canActivate: [authGuard],
         loadComponent: () => import('./core/home/home').then(m => m.Home)
     },
+    {
+        path: 'items', title: "Items", canActivate: [authGuard], data: { roles: ['user'] },
+        loadComponent: () => import('./features/items/item-table/item-table').then(m => m.ItemTable)
+    },
+    {
+        path: 'items/:itemId', title: "Edit item", canActivate: [authGuard], data: { roles: ['user'] },
+        loadComponent: () => import('./features/items/item-edit/item-edit').then(m => m.ItemEdit)
+    },
 ];
```

#### `frontend/src/app/core/navigation-bar/navigation-bar.html`

```diff

             <span matListItemTitle>Home</span>
         </a>
         }
+        <a mat-list-item routerLink="/items">
+            <mat-icon matListItemIcon>category</mat-icon>
+            <span matListItemTitle>Items</span>
+        </a>
+
         <a mat-list-item [matMenuTriggerFor]="menu">
             <mat-icon matListItemIcon>account_circle</mat-icon>
             <span matListItemTitle>You</span>
```


