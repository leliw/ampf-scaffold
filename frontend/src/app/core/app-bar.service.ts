import { computed, DestroyRef, inject, Service, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ActivatedRouteSnapshot, NavigationEnd, PRIMARY_OUTLET, Router, UrlTree } from '@angular/router';
import { filter, startWith } from 'rxjs';


export interface AppBarState {
    title?: string;
    backUrl?: string | UrlTree;
}

export interface AppBarRouteConfig {
    titleTemplate?: string;
    backUrl?: string;
}


@Service()
export class AppBarService {
    private readonly router = inject(Router);
    private readonly route = inject(ActivatedRoute);
    private readonly destroyRef = inject(DestroyRef);

    private readonly routeState = signal<AppBarState>({});
    private readonly updatedState = signal<AppBarState>({});

    readonly state = computed(() => {
        return {
            title: this.updatedState().title ?? this.routeState().title,
            backUrl: this.updatedState().backUrl ?? this.routeState().backUrl
        }
    });

    constructor() {
        this.router.events
            .pipe(
                filter(event => event instanceof NavigationEnd),
                startWith(null),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.reset();
                this.update();
            });
    }

    private update(): void {
        const route = this.findActiveRoute(this.route.snapshot);
        const config = route.data['appBar'] as AppBarRouteConfig | undefined;
        const params = this.getRouteParams(route);

        const backUrl = config?.backUrl
            ? this.router.parseUrl(this.interpolatePath(config.backUrl, params)) : undefined;

        const title = config?.titleTemplate
            ? this.interpolateText(config.titleTemplate, params) : undefined;
            this.routeState.set({ title, backUrl });
    }

    private getRouteParams(route: ActivatedRouteSnapshot): Record<string, string> {
        return Object.assign({}, ...route.pathFromRoot.map(snapshot => snapshot.params));
    }

    private interpolatePath(template: string, params: Record<string, string>): string {
        return template.replace(/:([a-zA-Z0-9_]+)/g, (_match, name: string) => {
            const value = params[name];
            if (value == null) {
                throw new Error(`Missing route parameter "${name}" for template "${template}"`);
            }
            return encodeURIComponent(String(value));
        });
    }

    private interpolateText(template: string, params: Record<string, string>): string {
        return template.replace(/:([a-zA-Z0-9_]+)/g, (_match, name: string) => {
            const value = params[name];
            if (value == null) {
                throw new Error(`Missing route parameter "${name}" for template "${template}"`);
            }
            return String(value);
        });
    }

    private findActiveRoute(route: ActivatedRouteSnapshot): ActivatedRouteSnapshot {
        let current = route;
        while (true) {
            const child = current.children.find(route => route.outlet === PRIMARY_OUTLET);
            if (!child) {
                return current;
            }
            current = child;
        }
    }

    setAppBar(state: AppBarState): void {
        this.updatedState.set(state);
    }

    setTitle(title: string | null | undefined): void {
        this.updatedState.update(current => ({ ...current, title: title ?? undefined }));
    }

    setBackUrl(backUrl?: string | UrlTree): void {
        this.updatedState.update(current => ({ ...current, backUrl }));
    }

    reset(): void {
        this.routeState.set({});
        this.updatedState.set({});
    }
}
