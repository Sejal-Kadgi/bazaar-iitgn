"""Turns the words typed in the search box into a MongoDB filter."""
import re

SEARCHED_FIELDS = ["title", "category", "description", "tags", "hostel"]
MAX_WORDS = 8


def word_pattern(word: str) -> str:
    """Match the word anywhere, and treat "MA101", "ma 101" and "MA-101" alike."""
    parts = re.findall(r"\d+|\D+", word)
    return r"[\s-]*".join(re.escape(part) for part in parts)


def text_filter(text: str) -> dict:
    """Every word must appear somewhere in the item, in any order."""
    words = [word for word in re.split(r"[\s,-]+", text) if word][:MAX_WORDS]
    if not words:
        return {}
    return {
        "$and": [
            {
                "$or": [
                    {field: {"$regex": word_pattern(word), "$options": "i"}}
                    for field in SEARCHED_FIELDS
                ]
            }
            for word in words
        ]
    }
