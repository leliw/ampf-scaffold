import { HttpClient, httpResource, HttpResourceRef } from '@angular/common/http';
import { inject, Service, Signal } from '@angular/core';
import { AbstractControl, FormControl, FormGroup } from '@angular/forms';
import { Observable } from 'rxjs';

export type FieldType =
    | 'text'
    | 'textarea'
    | 'number'
    | 'date'
    | 'select'
    | 'checkbox'
    | 'radio'
    | 'url'
    | 'group';

export interface FieldVisibilityCondition {
    field: string;
    equals: unknown;
}

export interface FieldDefinition {
    key: string;
    label: string;
    placeholder?: string | null;
    type?: FieldType;
    required?: boolean;
    css_class?: string | null;
    options?: string[] | null;
    children?: FieldDefinition[] | null;
    visible_if?: FieldVisibilityCondition | null;
    for_each_record_in?: string | null;
}

export interface FormDefinition {
    version: number;
    record_label: string;
    record_title_template?: string | null;
    css_class?: string | null;
    fields: FieldDefinition[];
}


// Angular control types

export type DynamicFormControl =
    | FormControl<unknown>
    | FormGroup<Record<string, AbstractControl>>;

export type DynamicFormGroup = FormGroup<Record<string, DynamicFormControl>>;


@Service()
export class FormDefinitionService {
    private readonly http = inject(HttpClient);

    private readonly endpoint = '/api';

    get(name: string): Observable<FormDefinition> {
        return this.http.get<FormDefinition>(`${this.endpoint}/${encodeURIComponent(name)}/definitions/form`);
    }

    getResource(name: Signal<string>): HttpResourceRef<FormDefinition | undefined> {
        return httpResource<FormDefinition>(() => {
            return `${this.endpoint}/${encodeURIComponent(name())}/definitions/form`;
        });
    }

}

