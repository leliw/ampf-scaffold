import { HttpClient, httpResource, HttpResourceRef } from "@angular/common/http";
import { inject, Service, Signal } from "@angular/core";
import { Observable } from "rxjs";

export type ColumnFieldType = 'text' | 'textarea' | 'number' | 'date' | 'select' | 'checkbox' | 'radio' | 'url';

export interface ColumnDefinition {
    key: string;
    label: string;
    type: ColumnFieldType;
    sortable: boolean;
}

export interface TableDefinition {
    title?: string | null;
    css_class?: string | null;
    icon?: string | null;
    actions: string[];
    record_label?: string | null;
    record_title_template?: string | null;
    columns: ColumnDefinition[];
}

@Service()
export class TableDefinitionService {
    private readonly http = inject(HttpClient);
    private readonly endpoint = '/api';

    get(name: string): Observable<TableDefinition> {
        return this.http.get<TableDefinition>(`${this.endpoint}/${encodeURIComponent(name)}/definitions/table`);
    }

    getResource(name: Signal<string>): HttpResourceRef<TableDefinition | undefined> {
        return httpResource<TableDefinition>(() => {
            return `${this.endpoint}/${encodeURIComponent(name())}/definitions/table`;
        });
    }
}
