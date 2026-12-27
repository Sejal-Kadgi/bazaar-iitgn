import { apiFetch, errorMessage } from "@/lib/api";

// Opens the chat about an item, or starts it. Returns the address of the chat page.
export async function openChat(listingId, sellerEmail) {
  const res = await apiFetch(`/chat/conversation`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ listing_id: listingId }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(errorMessage(data, "The chat could not be opened"));
  return `/chat?conversationId=${data.conversation._id}&with=${encodeURIComponent(sellerEmail)}`;
}
