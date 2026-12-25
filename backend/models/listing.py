from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class ListingSchema(BaseModel):
    """What a seller may set. The owner always comes from the login session."""

    model_config = ConfigDict(str_strip_whitespace=True)

    title: str = Field(min_length=1, max_length=120)
    price: int = Field(gt=0, le=1_000_000)
    category: str = Field(min_length=1, max_length=50)
    hostel: str = Field(min_length=1, max_length=100)
    images: List[str] = Field(default_factory=list, max_length=5)
    condition: str = Field("Good", max_length=50)
    description: str = Field("", max_length=3000)
    contact: str = Field("", max_length=200)
    tags: List[str] = Field(default_factory=list, max_length=20)


class ListingUpdateSchema(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    title: Optional[str] = Field(None, min_length=1, max_length=120)
    price: Optional[int] = Field(None, gt=0, le=1_000_000)
    category: Optional[str] = Field(None, min_length=1, max_length=50)
    hostel: Optional[str] = Field(None, min_length=1, max_length=100)
    images: Optional[List[str]] = Field(None, max_length=5)
    condition: Optional[str] = Field(None, max_length=50)
    description: Optional[str] = Field(None, max_length=3000)
    contact: Optional[str] = Field(None, max_length=200)
    tags: Optional[List[str]] = Field(None, max_length=20)
