from datetime import UTC, datetime
from typing import Annotated, ClassVar
from uuid import UUID, uuid4

from ampf.dynamic_cruds import FormFieldConfig, TableConfig
from ampf.dynamic_cruds.dynamic_form_model import FormConfig
from pydantic import BaseModel, Field


class ItemHeader(BaseModel):
    __table_config__: ClassVar[TableConfig] = TableConfig(
        title="Items 2",
        css_class="table-width-sm",
        hidden_columns=("id",),
        record_label="Item",
        record_title_template="{{title}}",
    )

    id: UUID = Field(default_factory=uuid4)
    title: str = Field(title="Title")
    created_at: datetime = Field(default_factory=lambda: datetime.now(UTC), title="Created at")
    updated_at: datetime = Field(default_factory=lambda: datetime.now(UTC), title="Updated at")


class ItemCreate(BaseModel):
    __form_config__: ClassVar[FormConfig] = FormConfig(record_label="Item 2", record_title_template="{{title}}")

    title: str = Field(title="Title")
    content: Annotated[str, Field("", title="Item content"), FormFieldConfig(type="textarea")]


class ItemUpdate(ItemCreate):
    title: str | None = None
    content: str | None = None


class Item(ItemHeader):
    content: str
