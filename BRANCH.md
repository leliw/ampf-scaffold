# CRUD Dynamic Form

 A simple frontend form dynamically generated from a Pydantic model definition.

## Backend

#### [backend/app/features/items/item_model.py](backend/app/features/items/item_model.py)

Revert actions to default value ("new", "edit", "delete").

```diff
class ItemHeader(BaseModel):
    __table_config__: ClassVar[TableConfig] = TableConfig(
        title="Items 2",
        css_class="table-width-sm",
         hidden_columns=("id",),
         record_label="Item",
         record_title_template="{{title}}",
-        actions=[]
     )
```

Add form and fields config.

```diff
 class ItemCreate(BaseModel):
-    title: str
-    content: str
+    __form_config__: ClassVar[FormConfig] = FormConfig(record_label="Item 2", record_title_template="{{title}}")
+
+    title: str = Field(title="Title")
+    content: Annotated[str, Field("", title="Item content"), FormFieldConfig(type="textarea")]
```

#### [backend/app/routers/items2.py](backend/app/routers/items2.py)

Add form definition and endpoint.

```diff
+@router.get("/definitions/form", response_model_exclude_none=True)
+def get_definition_form(dc: DependencyContainerDep) -> FormDefinition:
+    from features.items.item_service import ItemService
+
+    service = dc.get(ItemService)
+    return service.get_form_definition()
```

## Frontend

- [frontend/src/app/shared/dynamic-forms/dynamic-form-record/dynamic-form-record.html](frontend/src/app/shared/dynamic-forms/dynamic-form-record/dynamic-form-record.html)
- [frontend/src/app/shared/dynamic-forms/dynamic-form-record/dynamic-form-record.scss](frontend/src/app/shared/dynamic-forms/dynamic-form-record/dynamic-form-record.scss)
- [frontend/src/app/shared/dynamic-forms/dynamic-form-record/dynamic-form-record.ts](frontend/src/app/shared/dynamic-forms/dynamic-form-record/dynamic-form-record.ts)
- [frontend/src/app/shared/dynamic-forms/dynamic-form/dynamic-form.html](frontend/src/app/shared/dynamic-forms/dynamic-form/dynamic-form.html)
- [frontend/src/app/shared/dynamic-forms/dynamic-form/dynamic-form.ts](frontend/src/app/shared/dynamic-forms/dynamic-form/dynamic-form.ts)
- [frontend/src/app/shared/dynamic-forms/form-definition.service.ts](frontend/src/app/shared/dynamic-forms/form-definition.service.ts)

#### frontend/src/app/app.routes.ts

```diff
-import { ResolveFn, Routes } from '@angular/router';
+import { ActivatedRouteSnapshot, ResolveFn, Routes } from '@angular/router';
 import { authGuard } from './core/auth/auth.guard';
 import { MainLayout } from './core/main-layout/main-layout';
 
 
-const crudTitle: ResolveFn<string> = route => {
-    const name = route.paramMap.get('crudName') ?? 'Items';
-    const label = name
-        .replace(/[-_]/g, ' ')
-        .replace(/\b\w/g, char => char.toUpperCase());
+const appTitle = 'AMPF Scaffold';
 
-    const recordId = route.paramMap.get('recordId');
+function getCrudLabel(route: ActivatedRouteSnapshot): string {
+    const name = route.parent?.paramMap.get('crudName');
 
-    if (!recordId) return label;
-    return recordId === '__NEW__' ? `New ${label}` : `Edit ${label}`;
+    return name ? name.replace(/[-_]/g, ' ').replace(/\b\w/g, char => char.toUpperCase()) : appTitle;
+}
+
+const crudTitle: ResolveFn<string> = route => getCrudLabel(route);
+
+const crudRecordTitle: ResolveFn<string> = route => {
+    const label = getCrudLabel(route);
+    return route.routeConfig?.path === 'new' ? `New ${label}` : `Edit ${label}`;
 };
```

```diff
     {
         path: ':crudName', component: MainLayout, children: [
-            { path: '', title: crudTitle, loadComponent: () => import('./shared/dynamic-table-client-side/dynamic-table-client-side').then(m => m.DynamicTableClientSide) }
+            {
+                path: '', title: crudTitle,
+                loadComponent: () => import('./shared/dynamic-table-client-side/dynamic-table-client-side').then(m => m.DynamicTableClientSide)
+            },
+            {
+                path: 'new', title: crudRecordTitle, data: { showNavigation: false },
+                loadComponent: () => import('./shared/dynamic-forms/dynamic-form/dynamic-form').then(m => m.DynamicForm)
+            },
+            {
+                path: ':recordId/edit', title: crudRecordTitle, data: { showNavigation: false },
+                loadComponent: () => import('./shared/dynamic-forms/dynamic-form/dynamic-form').then(m => m.DynamicForm)
+            },
         ]
     },
```

#### [frontend/src/app/core/main-layout/main-layout.html](frontend/src/app/core/main-layout/main-layout.html)

Disable navigation bar for edit forms.

```diff
 <div class="full-screen-container">
     <div class="main-content">
-        <router-outlet/>
+        <router-outlet #outlet="outlet" />
     </div>
+    @if (!outlet.isActivated || outlet.activatedRouteData['showNavigation'] !== false) {
     <app-navigation-bar />
+    }
 </div>
```
