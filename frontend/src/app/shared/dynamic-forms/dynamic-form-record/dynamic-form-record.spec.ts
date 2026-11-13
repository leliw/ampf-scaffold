import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DynamicFormRecord } from './dynamic-form-record';

describe('DynamicFormRecord', () => {
  let component: DynamicFormRecord;
  let fixture: ComponentFixture<DynamicFormRecord>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DynamicFormRecord],
    }).compileComponents();

    fixture = TestBed.createComponent(DynamicFormRecord);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
