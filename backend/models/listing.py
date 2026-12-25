from typing import Annotated, List, Literal, Optional

from pydantic import AfterValidator, BaseModel, ConfigDict, Field

from constants import CATEGORIES, PICKUP_POINTS


def one_of(choices: list[str], name: str):
    def check(value: str) -> str:
        if value not in choices:
            raise ValueError(f"Please choose a {name} from the list")
        return value

    return AfterValidator(check)


Category = Annotated[str, one_of(CATEGORIES, "category")]
PickupPoint = Annotated[str, one_of(PICKUP_POINTS, "pickup location")]


class ListingSchema(BaseModel):
    """What a seller may set. The owner always comes from the login session."""

    model_config = ConfigDict(str_strip_whitespace=True)

    title: str = Field(min_length=1, max_length=120)
    price: int = Field(gt=0, le=1_000_000)
    category: Category
    hostel: PickupPoint
    images: List[str] = Field(default_factory=list, max_length=5)
    condition: str = Field("Good", max_length=50)
    description: str = Field("", max_length=3000)
    contact: str = Field("", max_length=200)
    tags: List[str] = Field(default_factory=list, max_length=20)


class ListingUpdateSchema(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    title: Optional[str] = Field(None, min_length=1, max_length=120)
    price: Optional[int] = Field(None, gt=0, le=1_000_000)
    category: Optional[Category] = None
    hostel: Optional[PickupPoint] = None
    images: Optional[List[str]] = Field(None, max_length=5)
    condition: Optional[str] = Field(None, max_length=50)
    description: Optional[str] = Field(None, max_length=3000)
    contact: Optional[str] = Field(None, max_length=200)
    tags: Optional[List[str]] = Field(None, max_length=20)


class ListingStatusSchema(BaseModel):
    status: Literal["available", "sold"]
