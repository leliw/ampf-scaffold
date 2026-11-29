# Branch - users & auth

Authorization and authentication. This branch is responsible for managing user accounts, including login, password management and user roles.
It also handles token generation and validation for secure access to the application.

It also adds Google Cloud Platform (GCP) deployment support and integration tests in GCP.

Changes are relative to [infra](https://github.com/leliw/ampf-scaffold/tree/infra) branch [doc](./BRANCH%20-%20Infra.md).

## Backend

### Application

- [`backend/app/core/roles.py`](backend/app/core/roles.py)
- [`backend/app/core/users/user_model.py`](backend/app/core/users/user_model.py)
- [`backend/app/core/users/user_service.py`](backend/app/core/users/user_service.py)
- [`backend/app/routers/auth.py`](backend/app/routers/auth.py)
- [`backend/app/routers/users.py`](backend/app/routers/users.py)

#### [`backend/app/main.py`](backend/app/main.py)

```diff
 from fastapi import FastAPI, HTTPException, Request
 from fastapi.responses import JSONResponse
 from log_config import setup_logging
-from routers import config
+from routers import auth, config, users
 from version import __version__
 
+app.include_router(auth.router, prefix="/api")
 app.include_router(config.router, prefix="/api/config")
+app.include_router(users.router, prefix="/api/users")
 
 @app.get("/api/ping")
 async def ping() -> None:
```

#### [`backend/app/storage_def.py`](backend/app/storage_def.py)

```diff
 from ampf.base import BaseAsyncCollectionStorage, BaseAsyncFactory, CollectionDef
 from ampf.dependency import DependencyRegistry
 from core.feature_flags import FeatureFlags
-from pydantic import BaseModel
+from core.users.user_model import UserInDB
 
 # fmt: off
-STORAGE_DEF = [
-    CollectionDef("collection", BaseModel, "id", subcollections=[
+STORAGE_DEF: list[CollectionDef] = [
+    CollectionDef("users", UserInDB, "username", subcollections=[
     ])
 ]
 # fmt: on
```

#### `backend/.vscode/settings.json`

```diff
 {
     "python.testing.pytestArgs": [
         "tests/unit",
-        // "tests/integration",
+        "tests/integration",
         "--cov=app",
         "--no-cov-on-fail",
         "--cov-fail-under=90",
```

#### `backend/app/app_state.py`

```diff
class AppState(BaseAppState):
 
     @classmethod
     def create(cls, config: AppConfig) -> "AppState":
-        if config.data_dir:
+        if config.gcp_root_storage or config.gcp_bucket_name or config.gcp_database:
+            from ampf.gcp import GcpAsyncFactory
+
+            factory = GcpAsyncFactory(
+                root_storage=config.gcp_root_storage,
+                bucket_name=config.gcp_bucket_name,
+                project_id=config.project_id,
+                database=config.gcp_database,
+            )
+        elif config.data_dir:
             from ampf.local import LocalAsyncFactory
 
             factory = LocalAsyncFactory(config.data_dir)
```

#### `backend/app/core/app_config.py`

```diff
+from ampf.auth import AuthConfig, DefaultUser, ResetPasswordMailConfig, SmtpConfig
 from pydantic_settings import BaseSettings, SettingsConfigDict
 from version import __version__
```

```diff
class AppConfig(BaseSettings):
     production: bool = True
 
     data_dir: str | None = None
+
+    project_id: str | None = None
+    gcp_database: str | None = None
+    gcp_root_storage: str = ""
+    gcp_bucket_name: str | None = None
+
+    auth: AuthConfig = AuthConfig(jwt_secret_key="")
+    default_user: DefaultUser = DefaultUser(username="admin", password="")
+    smtp: SmtpConfig = SmtpConfig()
+    reset_password_mail: ResetPasswordMailConfig = ResetPasswordMailConfig()
```

#### `backend/app/dependencies.py`

```diff
+import logging
 from contextlib import asynccontextmanager
 from typing import Annotated
 
-from ampf.dependency import DependencyRegistry, get_dependency
+from ampf.auth import AuthService, InsufficientPermissionsError, TokenPayload
+from ampf.base import BaseAsyncFactory, EmailTemplate, SmtpEmailSender
+from ampf.dependency import DependencyContainer, DependencyRegistry, get_dependency
 from app_state import AppState
 from core.app_config import AppConfig
-from fastapi import Depends, FastAPI, HTTPException
+from core.roles import Role
+from core.users.user_service import UserService
+from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException
+from fastapi.security import OAuth2PasswordBearer
+
+_log = logging.getLogger(__name__)
 
```

```diff
def lifespan(config: AppConfig):
 AppConfigDep = Annotated[AppConfig, Depends(get_dependency(AppConfig))]
+FactoryDep = Annotated[BaseAsyncFactory, Depends(get_dependency(BaseAsyncFactory))]
 
 
 def not_production(config: AppConfigDep) -> bool:
     if config.production:
         raise HTTPException(status_code=404, detail="Not found")
     return not config.production
+
+
+@DependencyRegistry.register
+def get_user_service(config: AppConfig, factory: BaseAsyncFactory) -> UserService:
+    return UserService(factory.get_collection("users"), config.default_user)
+
+
+def get_auth_service(config: AppConfigDep, factory: FactoryDep) -> AuthService:
+    return AuthService(
+        storage_factory=factory,
+        user_service=DependencyRegistry.get(UserService),
+        auth_config=config.auth,
+        email_sender_service=SmtpEmailSender(**config.smtp.model_dump()),
+        reset_mail_template=EmailTemplate(**config.reset_password_mail.model_dump()),
+    )
+
+
+AuthServiceDep = Annotated[AuthService, Depends(get_auth_service)]
+AuthTokenDep = Annotated[str, Depends(OAuth2PasswordBearer(tokenUrl="api/login"))]
+OptionalAuthTokenDep = Annotated[str, Depends(OAuth2PasswordBearer(tokenUrl="api/login", auto_error=False))]
+
+
+async def decode_token(auth_service: AuthServiceDep, token: AuthTokenDep) -> TokenPayload:
+    return await auth_service.decode_token(token)
+
+
+async def optional_decode_token(auth_service: AuthServiceDep, token: OptionalAuthTokenDep) -> TokenPayload | None:
+    if not token:
+        _log.debug("No token provided")
+        return None
+    return await auth_service.decode_token(token)
+
+
+TokenPayloadDep = Annotated[TokenPayload, Depends(decode_token)]
+OptionalTokenPayloadDep = Annotated[TokenPayload | None, Depends(optional_decode_token)]
+
+
+class Authorize:
+    """Dependency for authorizing users based on their role."""
+
+    def __init__(self, required_role: Role | None = None):
+        self.required_role = required_role
+
+    def __call__(self, token_payload: TokenPayloadDep) -> bool:
+        if not self.required_role or self.required_role in token_payload.roles:
+            return True
+        else:
+            raise InsufficientPermissionsError()
+
+
+async def get_dependency_container(background_tasks: BackgroundTasks, token_payload: TokenPayloadDep):
+    with DependencyRegistry.scope() as container:
+        container.add(background_tasks)
+        if token_payload:
+            container.add(token_payload)
+        yield container
+
+
+DependencyContainerDep = Annotated[DependencyContainer, Depends(get_dependency_container)]
```

#### `backend/.env.example`

```diff
PRODUCTION=True
 WORKERS=3
 
 DATA_DIR=./data/
+
+AUTH__JWT_SECRET_KEY=
+DEFAULT_USER__USERNAME=
+DEFAULT_USER__EMAIL=
+DEFAULT_USER__PASSWORD=
+
+SMTP__HOST=
+SMTP__PORT=
+SMTP__USERNAME=
+SMTP__PASSWORD=
+SMTP__USE_SSL=
+
+RESET_PASSWORD_MAIL__SENDER=
+RESET_PASSWORD_MAIL__SUBJECT="Password reset"
+RESET_PASSWORD_MAIL__BODY_TEMPLATE="Hello,
+        
+You are receiving this email because you requested a password reset.
+To reset your password, please enter the following code into the form: {reset_code}
+This code is valid for {reset_code_expire_minutes} minutes.
+If you did not request a password reset, please ignore this email.
+"
+
+FEATURE_FLAGS=
```

#### `backend/pyproject.toml`

```diff
 version = "0.1.0"
 description = "Add your description here"
 requires-python = ">=3.13"
 dependencies = [
-    "ampf[fastapi]>=0.17.0a0",
+    "ampf[fastapi,gcp]>=0.17.0a0",
     "fastapi>=0.139.2",
     "gunicorn>=26.0.0",
     "pydantic>=2.13.4",
```

### Tests

- [`backend/tests/conftest.py`](backend/tests/conftest.py)
- [`backend/tests/integration/conftest.py`](backend/tests/integration/conftest.py)
- [`backend/tests/integration/test_users.py`](backend/tests/integration/test_users.py)
- [`backend/tests/unit/routers/test_users.py`](backend/tests/unit/routers/test_users.py)

#### `backend/tests/unit/conftest.py`

```diff
from collections.abc import Generator
 
 import main
 import pytest
-from ampf.base import BaseAsyncFactory, BaseFactory
+from ampf.auth import AuthConfig, DefaultUser
 from ampf.testing import ApiTestClient
-from app_state import AppState
 from core.app_config import AppConfig
 from dependencies import lifespan
 from log_config import setup_logging
```

```diff
 def config() -> AppConfig:
     return AppConfig(
         data_dir=None,
         production=False,
+        default_user=DefaultUser(username="test", email="test@test.com", password="test"),
+        auth=AuthConfig(jwt_secret_key="test"),
     )
```


## Frontend

- [`frontend/src/app/core/auth/auth-state.service.ts`](frontend/src/app/core/auth/auth-state.service.ts)
- [`frontend/src/app/core/auth/auth.guard.ts`](frontend/src/app/core/auth/auth.guard.ts)
- [`frontend/src/app/core/auth/auth.interceptor.ts`](frontend/src/app/core/auth/auth.interceptor.ts)
- [`frontend/src/app/core/auth/auth.service.ts`](frontend/src/app/core/auth/auth.service.ts)

- [`frontend/src/app/core/auth/change-password-form/change-password-form.component.html`](frontend/src/app/core/auth/change-password-form/change-password-form.component.html)
- [`frontend/src/app/core/auth/change-password-form/change-password-form.component.ts`](frontend/src/app/core/auth/change-password-form/change-password-form.component.ts)

- [`frontend/src/app/core/auth/login-form/login-form.component.html`](frontend/src/app/core/auth/login-form/login-form.component.html)
- [`frontend/src/app/core/auth/login-form/login-form.component.scss`](frontend/src/app/core/auth/login-form/login-form.component.scss)
- [`frontend/src/app/core/auth/login-form/login-form.component.ts`](frontend/src/app/core/auth/login-form/login-form.component.ts)

- [`frontend/src/app/core/auth/reset-password-form/reset-password-form.component.html`](frontend/src/app/core/auth/reset-password-form/reset-password-form.component.html)
- [`frontend/src/app/core/auth/reset-password-form/reset-password-form.component.scss`](frontend/src/app/core/auth/reset-password-form/reset-password-form.component.scss)
- [`frontend/src/app/core/auth/reset-password-form/reset-password-form.component.ts`](frontend/src/app/core/auth/reset-password-form/reset-password-form.component.ts)

- [`frontend/src/app/core/auth/reset-password-request-form/reset-password-request-form.component.html`](frontend/src/app/core/auth/reset-password-request-form/reset-password-request-form.component.html)
- [`frontend/src/app/core/auth/reset-password-request-form/reset-password-request-form.component.scss`](frontend/src/app/core/auth/reset-password-request-form/reset-password-request-form.component.scss)
- [`frontend/src/app/core/auth/reset-password-request-form/reset-password-request-form.component.ts`](frontend/src/app/core/auth/reset-password-request-form/reset-password-request-form.component.ts)

- [`frontend/src/app/core/auth/role.service.ts`](frontend/src/app/core/auth/role.service.ts)

- [`frontend/src/app/core/users/user-edit/user-edit.html`](frontend/src/app/core/users/user-edit/user-edit.html)
- [`frontend/src/app/core/users/user-edit/user-edit.scss`](frontend/src/app/core/users/user-edit/user-edit.scss)
- [`frontend/src/app/core/users/user-edit/user-edit.ts`](frontend/src/app/core/users/user-edit/user-edit.ts)

- [`frontend/src/app/core/users/user-table/user-table.html`](frontend/src/app/core/users/user-table/user-table.html)
- [`frontend/src/app/core/users/user-table/user-table.scss`](frontend/src/app/core/users/user-table/user-table.scss)
- [`frontend/src/app/core/users/user-table/user-table.ts`](frontend/src/app/core/users/user-table/user-table.ts)

- [`frontend/src/app/core/users/user.service.ts`](frontend/src/app/core/users/user.service.ts)
- [`frontend/src/app/core/validators/index.ts`](frontend/src/app/core/validators/index.ts)
- [`frontend/src/app/core/validators/password.validators.ts`](frontend/src/app/core/validators/password.validators.ts)

- [`frontend/src/app/shared/base-dictionary.service.ts`](frontend/src/app/shared/base-dictionary.service.ts)
- [`frontend/src/app/shared/fullscreen-loader.service.ts`](frontend/src/app/shared/fullscreen-loader.service.ts)

- [`frontend/src/app/shared/mat-table-data-source-client-side.spec.ts`](frontend/src/app/shared/mat-table-data-source-client-side.spec.ts)
- [`frontend/src/app/shared/mat-table-data-source-client-side.ts`](frontend/src/app/shared/mat-table-data-source-client-side.ts)
- [`frontend/src/app/shared/simple-dialog.component.ts`](frontend/src/app/shared/simple-dialog.component.ts)
- [`frontend/src/app/shared/url-synced-mat-table-data-source.ts`](frontend/src/app/shared/url-synced-mat-table-data-source.ts)
- [`frontend/src/app/shared/utils/signal-form.util.ts`](frontend/src/app/shared/utils/signal-form.util.ts)
- [`frontend/src/styles/tables.scss`](frontend/src/styles/tables.scss)

#### `frontend/src/app/app.config.ts`

```diff
 import localePl from '@angular/common/locales/pl';
 import { ApplicationConfig, inject, LOCALE_ID, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
 import { MAT_DATE_LOCALE, provideNativeDateAdapter } from '@angular/material/core';
 import { provideRouter, withComponentInputBinding } from '@angular/router';
-import { provideHttpClient } from '@angular/common/http';
+import { provideHttpClient, withInterceptors } from '@angular/common/http';
 import { routes } from './app.routes';
 import { ConfigService } from './core/config.service';
+import { authInterceptor } from './core/auth/auth.interceptor';
 
 registerLocaleData(localePl);
```

```diff
 function getBrowserLocale(): string {
 
 export const appConfig: ApplicationConfig = {
     providers: [
-        provideHttpClient(),
+        provideHttpClient(withInterceptors([authInterceptor])),
         provideAppInitializer(() => {
             const configService = inject(ConfigService);
             return configService.loadConfig();
```

#### `frontend/src/app/app.routes.ts`

```diff
 import { Routes } from '@angular/router';
+import { authGuard } from './core/auth/auth.guard';
 
 export const routes: Routes = [
     { path: '', redirectTo: 'home', pathMatch: 'full' },
-    { path: 'home', title: "AMPF Scaffold", loadComponent: () => import('./core/home/home').then(m => m.Home) },
+    {
+        path: 'login', title: "AMPF Scaffold - Sign In",
+        loadComponent: () => import('./core/auth/login-form/login-form.component').then(m => m.LoginFormComponent)
+    },
+    {
+        path: 'change-password', title: "Change password", canActivate: [authGuard],
+        loadComponent: () => import('./core/auth/change-password-form/change-password-form.component').then(m => m.ChangePasswordFormComponent)
+    },
+    {
+        path: 'reset-password-request', title: "Reset password request",
+        loadComponent: () => import('./core/auth/reset-password-request-form/reset-password-request-form.component').then(mod => mod.ResetPasswordRequestFormComponent)
+    },
+    {
+        path: 'reset-password', title: "Reset password",
+        loadComponent: () => import('./core/auth/reset-password-form/reset-password-form.component').then(mod => mod.ResetPasswordFormComponent)
+    },
+    {
+        path: 'users', title: "Users", canActivate: [authGuard], data: { roles: ['admin'] },
+        loadComponent: () => import('./core/users/user-table/user-table').then(m => m.UserTable)
+    },
+    {
+        path: 'users/:username', title: "Edit user", canActivate: [authGuard], data: { roles: ['admin'] },
+        loadComponent: () => import('./core/users/user-edit/user-edit').then(m => m.UserEdit)
+    },    
+    {
+        path: 'users/:username/change-password', title: "Change password", canActivate: [authGuard], data: { roles: ['admin'] },
+        loadComponent: () => import('./core/auth/change-password-form/change-password-form.component').then(m => m.ChangePasswordFormComponent)
+    },
+    {
+        path: 'home', title: "AMPF Scaffold", canActivate: [authGuard],
+        loadComponent: () => import('./core/home/home').then(m => m.Home)
+    },
 ];
```

#### `frontend/src/app/app.ts`

```diff
-import { Component, inject, signal } from '@angular/core';
+import { Component } from '@angular/core';
 import { RouterOutlet } from '@angular/router';
 
 @Component({
-  selector: 'app-root',
-  imports: [RouterOutlet],
-  templateUrl: './app.html',
-  styleUrl: './app.scss'
+    selector: 'app-root',
+    imports: [RouterOutlet],
+    templateUrl: './app.html',
+    styleUrl: './app.scss'
 })
 export class App {
-  protected readonly title = signal('frontend');
 }
```

#### `frontend/src/app/core/navigation-bar/navigation-bar.html`

```diff
             <span matListItemTitle>Home</span>
         </a>
         }
+        <a mat-list-item [matMenuTriggerFor]="menu">
+            <mat-icon matListItemIcon>account_circle</mat-icon>
+            <span matListItemTitle>You</span>
+        </a>
     </mat-nav-list>
 </mat-toolbar>
+
+<mat-menu #menu="matMenu">
+    @if (authStateService.hasRole("admin")) {
+    <button mat-menu-item routerLink="/users" routerLinkActive="active-link">
+        <mat-icon>manage_accounts</mat-icon>
+        <span>Users</span>
+    </button>
+    }
+    <button mat-menu-item routerLink="/change-password">
+        <mat-icon>key</mat-icon>
+        <span>Change password</span>
+    </button>
+    <button mat-menu-item (click)="logout()">
+        <mat-icon>logout</mat-icon>
+        <span>Sign out</span>
+    </button>
+</mat-menu>
 <footer class="footer-version" aria-label="Application version">
     v{{ configService.config()?.version ?? 'unknown' }}
 </footer>
```

#### `frontend/src/app/core/navigation-bar/navigation-bar.ts`

```diff
 import { Component, inject, input } from '@angular/core';
-import { MatIconModule } from '@angular/material/icon';
-import { MatListModule } from '@angular/material/list';
-import { MatToolbarModule } from '@angular/material/toolbar';
+import { MatIconModule } from "@angular/material/icon";
+import { MatListModule } from "@angular/material/list";
+import { MatMenuModule } from "@angular/material/menu";
+import { MatToolbarModule } from "@angular/material/toolbar";
 import { RouterModule } from '@angular/router';
+import { AuthStateService } from '../auth/auth-state.service';
+import { AuthService } from '../auth/auth.service';
 import { ConfigService } from '../config.service';
 
 @Component({
```

```diff
 from '../config.service';
         MatListModule,
         MatIconModule,
         RouterModule,
+        MatMenuModule,
     ],
     templateUrl: './navigation-bar.html',
     styleUrl: './navigation-bar.scss',
```

```diff
 import { ConfigService } from '../config.service';
 export class NavigationBar {
     public configService = inject(ConfigService);
     showHome = input(true);
+
+    private authService = inject(AuthService);
+    public authStateService = inject(AuthStateService);
+
+    logout() {
+        this.authService.logout().subscribe()
+    }
 }
```

#### `frontend/src/styles.scss`

```diff
 @use './styles/layouts' as *;
 @use './styles/shared' as *;
 @use './styles/forms' as *;
+@use './styles/tables' as *;
 
```

#### `frontend/src/styles/navigation-bar.scss`

## Infra

#### `infra/outputs.tf`

```diff
 output "service_account_key" {
 }
 output "env_file" {
   value = module.app.env_file
+  sensitive = true
 }
```

#### `infra/required_apis.tf`

```diff
 resource "google_project_service" "required_apis" {
   for_each = toset([
     "cloudresourcemanager.googleapis.com",
+    "firestore.googleapis.com",
+    "secretmanager.googleapis.com",
   ])
 
   project                    = var.project_id
```

#### `infra/services/app/main.tf`

```diff
 locals {
   service_account_name         = "${var.name_prefix}-${local.service_name}-sa"
   service_account_display_name = "Service Account for Cloud Run - ${var.name_prefix}-${local.service_name}"
   service_account_roles = [
+    "roles/datastore.user",               # Uses Firestore
+    "roles/secretmanager.secretAccessor", # Reads secrets 
+    # OpenTelemetry
     "roles/logging.logWriter",       # Logi
     "roles/monitoring.metricWriter", # Metryki
     "roles/cloudtrace.agent",        # Trace'y
```

```diff
 locals {
   pubsub_subscriptions = {}
   env_vars_plain = merge(var.env_vars_plain,
     {
+      DEFAULT_USER__EMAIL         = "marcin.leliwa@gmail.com"
+      SMTP__HOST                  = "s14.cyber-folks.pl"
+      SMTP__PORT                  = 465
+      SMTP__USERNAME              = "reset-password@leliwa.priv.pl"
+      SMTP__USE_SSL               = "True"
+      RESET_PASSWORD_MAIL__SENDER = "reset-password@leliwa.priv.pl"
+      WORKERS                     = 3
+
       GOOGLE_CLOUD_PROJECT = var.project_id
       PROJECT_ID           = var.project_id
-      WORKERS              = 3
+      GCP_DATABASE         = google_firestore_database.database.name
     },
     !var.create_app ? {
       for key, sub in local.pubsub_subscriptions :
-      "${key}_NAME" => sub
+      "${key}" => sub
     } : {}
   )
+  env_vars_secrets = {
+    AUTH__JWT_SECRET_KEY       = "AUTH__JWT_SECRET_KEY"
+    DEFAULT_USER__PASSWORD     = "DEFAULT_USER__PASSWORD"
+    SMTP__PASSWORD             = "SMTP__PASSWORD"
+  }
 }
 
 module "service_account" {
```

```diff
 module "app" {
   cpu_limit             = "250m"
   memory_limit          = "512Mi"
   env_vars_plain        = local.env_vars_plain
-  env_vars_secrets      = var.env_vars_secrets
+  env_vars_secrets      = local.env_vars_secrets
 }
 
 module "pubsub_topics" {
```

```diff
 module "custom_domain" {
   service_id    = try(module.app[0].name, null)
   custom_domain = var.custom_domain
 }
+
+resource "google_firestore_database" "database" {
+  project                 = var.project_id
+  name                    = "${var.name_prefix}-${local.service_name}"
+  location_id             = var.region
+  type                    = "FIRESTORE_NATIVE"
+  delete_protection_state = var.environment == "prod" ? "DELETE_PROTECTION_ENABLED" : "DELETE_PROTECTION_DISABLED"
+}
+
+data "google_secret_manager_secret_version" "secrets" {
+  for_each = local.env_vars_secrets
+
+  project = var.project_id
+  secret  = each.value
+}
```

#### `infra/services/app/outputs.tf`

```diff
 output "env_file" {
       "${key}=\"${val}\""
       if val != null
     ],
+    [
+      for key, secret in data.google_secret_manager_secret_version.secrets :
+      "${key}=\"${secret.secret_data}\""
+    ],
     [""]
   ))
+  sensitive = true
 }
```
