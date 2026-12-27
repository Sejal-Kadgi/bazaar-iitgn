from typing import Annotated, List, Literal, Optional

from pydantic import AfterValidator, BaseModel, ConfigDict, Field

from config import IMAGE_URL_PREFIX
from constants import CATEGORIES, MAX_PHOTOS, PICKUP_POINTS


def one_of(choices: list[str], name: str):
    def check(value: str) -> str:
        if value not in choices:
            raise ValueError(f"Please choose a {name} from the list")
        return value

    return AfterValidator(check)


def uploaded_here(url: str) -> str:
    if not url.startswith(IMAGE_URL_PREFIX):
        raise ValueError("Please upload the photo again")
    return url


Photo = Annotated[str, Field(max_length=500), AfterValidator(uploaded_here)]
Category = Annotated[str, one_of(CATEGORIES, "category")]
PickupPoint = Annotated[str, one_of(PICKUP_POINTS, "pickup location")]


class ListingSchema(BaseModel):
    """What a seller may set. The owner always comes from the login session."""

    model_config = ConfigDict(str_strip_whitespace=True)

    title: str = Field(min_length=1, max_length=120)
    price: int = Field(gt=0, le=1_000_000)
    category: Category
    hostel: PickupPoint
    images: List[Photo] = Field(default_factory=list, max_length=MAX_PHOTOS)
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
    images: Optional[List[Photo]] = Field(None, max_length=MAX_PHOTOS)
    condition: Optional[str] = Field(None, max_length=50)
    description: Optional[str] = Field(None, max_length=3000)
    contact: Optional[str] = Field(None, max_length=200)
    tags: Optional[List[str]] = Field(None, max_length=20)


class ListingStatusSchema(BaseModel):
    status: Literal["available", "sold"]
