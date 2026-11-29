# Branch - infra

## File structure

- _root_ - one definition for the whole application, it uses `services`
- `modules` - universal module definitions (the same for all projects)
- `services` - service definitions, they use `modules`
- `env` - environment definitions and outputs

### _root_

Common definition for all services.

- [variables.tf](./infra/variables.tf)
- [main.tf](./infra/main.tf)
- [outputs.tf](./infra/outputs.tf)
- [artifact_registry.tf](./infra/artifact_registry.tf) - definition of Docker image registry
- [required_apis.tf](./infra/required_apis.tf) - definitions of required APIs

### Modules

- [cloud_run_service](./infra/modules/cloud_run_service)
- [custom_domain](./infra/modules/custom_domain)
- [pubsub-topic-with-dlq](./infra/modules/pubsub-topic-with-dlq)
- [secret_password](./infra/modules/secret_password)
- [service_account](./infra/modules/service_account)
- [storage_bucket](./infra/modules/storage_bucket)

### Services

Folders with service definitions. At least one folder named "app" should exist.

- [app/variables.tf](./infra/services/app/variables.tf)
- [app/main.tf](./infra/services/app/main.tf)
- [app/outputs.tf](./infra/services/app/outputs.tf)

### Env

Standard environment names:

- `prod` - production
- `stg` - staging (preproduction)
- `uat` - user acceptance tests
- `int` - environment required for integration tests
- `dev` - environment required for local development
- `lcl` - local or partially local run

Files in each environment subdirectory:

Inputs:

- `terraform.tfvars` - definitions of application variables
- `backend.hcl` - backend variable definitions, for GCP they are:
  - `bucket` - bucket name, it can be the same for all environments and applications
  - `prefix` - it should contain application and environment names, if the environment is a local run, also add computer or developer name, i.e. `prefix = "knowledge-base/dev/ml"`

Outputs:

- `.env` or `.env.*` - environment file for application or service
- `.gcp_credentials.json` or `.gcp_credentials.*.json` - GCP credentials file for application or service

Deploy an environment:

```bash
cd infra
./deploy.sh <env>
cd ..
```

Destroy an environment:

```bash
cd infra
./destroy.sh <env>
cd ..
```

## Core & shared features

### AppBar (frontend)

According to [Material Design 3](https://m3.material.io/components/app-bars/overview) AppBar is located on top of viewport.
It contains:

- leading button (back) - if backUrl is set
- headline (tilte) - always

---

Add Component & service.

- [frontend/src/app/core/app-bar.service.ts](frontend/src/app/core/app-bar.service.ts)
- [frontend/src/app/core/app-bar/app-bar.ts](frontend/src/app/core/app-bar/app-bar.ts)
- [frontend/src/app/core/app-bar/app-bar.html](frontend/src/app/core/app-bar/app-bar.html)

Modify layout.

#### [frontend/src/app/core/main-layout/main-layout.ts](frontend/src/app/core/main-layout/main-layout.ts)

```diff
 import { Component } from '@angular/core';
 import { RouterOutlet } from '@angular/router';
+import { AppBar } from '../app-bar/app-bar';
 import { NavigationBar } from '../navigation-bar/navigation-bar';
 

 @Component({
   selector: 'app-main-layout',
   imports: [
+    AppBar,
     NavigationBar,
    RouterOutlet,
   ],
   templateUrl: './main-layout.html',
   styleUrl: './main-layout.scss',
```

#### [frontend/src/app/core/main-layout/main-layout.html](frontend/src/app/core/main-layout/main-layout.html)

```diff
 <div class="full-screen-container">
+    @if (!outlet.isActivated || outlet.activatedRouteData['showAppBar'] !== false) {
+    <app-app-bar />
+    }
     <div class="main-content">
        <router-outlet #outlet="outlet" />
     </div>
    @if (!outlet.isActivated || outlet.activatedRouteData['showNavigation'] !== false) {
     <app-navigation-bar />
    }
 </div>
```

Add **appBar** configuration in `app.routes.ts`. Here you can use uri parameters.

```diff
    {
        path: ':recordId/view', title: crudRecordTitle, canActivate: [authGuard],
+        data: { roles: ['user'], showNavigation: false, appBar: {titleTemplate: "CRUD :crudName: :recordId", backUrl: "/:crudName"}},
        loadComponent: () => import('./shared/dynamic-views/dynamic-view/dynamic-view').then(m => m.DynamicView)
    },
```

You can also add dynamic `title` (and `backUrl`) in a component.

```typescript
  constructor() {
    effect(() => {
      this.appBarService.setTitle(this.title());
    })
  }
```
