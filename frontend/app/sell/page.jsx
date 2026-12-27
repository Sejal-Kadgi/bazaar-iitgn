"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import PhotoPicker from "@/components/PhotoPicker";
import SiteHeader from "@/components/SiteHeader";
import { apiFetch, errorMessage } from "@/lib/api";
import { CATEGORIES, PICKUP_POINTS } from "@/lib/constants";
import { useSession } from "@/lib/session";
import { showError, showToast } from "@/lib/toast";

const CONDITIONS = ["New", "Like New", "Good", "Used", "Old but Working"];
const EMPTY_FORM = {
  title: "", category: "", price: "", condition: "", hostel: "", description: "", contact: "",
  tags: "",
};

// The unfinished form is kept in this browser, for one person, until it is posted
const draftKey = (email) => `sell-draft:${email}`;

function readDraft(email) {
  try {
    return { ...EMPTY_FORM, ...JSON.parse(localStorage.getItem(draftKey(email))) };
  } catch {
    return EMPTY_FORM;
  }
}

function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="hint block">{hint}</span>}
    </label>
  );
}

function SellPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("edit");

  const { email } = useSession();
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [hasDraft, setHasDraft] = useState(false);
  const [photos, setPhotos] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingEditData, setIsLoadingEditData] = useState(false);

  const fetchListingForEdit = async (listingId) => {
    try {
      setIsLoadingEditData(true);

      const res = await apiFetch(`/listings/${listingId}`);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data?.detail || "Failed to fetch listing");
      }

      setFormData({
        title: data.title || "",
        category: data.category || "",
        price: data.price ? String(data.price) : "",
        condition: data.condition || "",
        hostel: data.hostel || "",
        description: data.description || "",
        contact: data.contact || "",
        tags: Array.isArray(data.tags) ? data.tags.join(", ") : "",
      });

      setPhotos(
        (Array.isArray(data.images) ? data.images : []).map((url) => ({ id: url, url }))
      );
    } catch (error) {
      console.error("Error fetching listing for edit:", error);
      showError(error.message || "The listing could not be loaded");
    } finally {
      setIsLoadingEditData(false);
    }
  };

  useEffect(() => {
    if (editId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      fetchListingForEdit(editId);
    } else if (email) {
      const draft = readDraft(email);
      setFormData(draft);
      setHasDraft(Object.values(draft).some(Boolean));
    }
  }, [editId, email]);

  const handleChange = (e) => {
    const next = { ...formData, [e.target.name]: e.target.value };
    setFormData(next);
    if (editId || !email) return;
    try {
      localStorage.setItem(draftKey(email), JSON.stringify(next));
    } catch {
      // The browser may block storage. The form still works without a draft.
    }
  };

  const clearDraft = () => {
    localStorage.removeItem(draftKey(email));
    setHasDraft(false);
  };

  const uploadPhoto = async (photo) => {
    if (photo.url) return photo;

    const body = new FormData();
    body.append("file", photo.blob, "photo.jpg");
    const res = await apiFetch(`/listings/upload-image`, { method: "POST", body });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(errorMessage(data, "A photo could not be uploaded"));
    return { ...photo, url: data.image_url };
  };

  // Uploads new photos together. Finished ones are kept, so trying again is quick.
  const uploadPhotos = async () => {
    const results = await Promise.allSettled(photos.map(uploadPhoto));
    const uploaded = results.map((result, i) =>
      result.status === "fulfilled" ? result.value : photos[i]
    );
    setPhotos(uploaded);
    const failed = results.find((result) => result.status === "rejected");
    if (failed) throw failed.reason;
    return uploaded.map((photo) => photo.url);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    setIsSubmitting(true);

    try {
      const images = await uploadPhotos();

      const payload = {
        title: formData.title.trim(),
        category: formData.category.trim(),
        price: parseInt(formData.price, 10),
        condition: formData.condition.trim() || "Good",
        hostel: formData.hostel.trim(),
        description: formData.description.trim(),
        contact: formData.contact.trim(),
        images,
        tags: formData.tags
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
      };

      let res;

      if (editId) {
        // EDIT MODE
        res = await apiFetch(`/listings/${editId}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        });
      } else {
        // CREATE MODE
        res = await apiFetch(`/listings/`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        });
      }

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(
          errorMessage(
            data,
            editId ? "Failed to update listing" : "Failed to create listing"
          )
        );
      }

      if (!editId) clearDraft();
      showToast(editId ? "Changes saved" : "Your item is on sale");
      router.push("/dashboard");
    } catch (error) {
      console.error(editId ? "Error updating listing:" : "Error creating listing:", error);
      showError(error.message || "That did not work. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitLabel = isSubmitting
    ? photos.some((photo) => !photo.url)
      ? "Uploading photos..."
      : "Saving..."
    : editId
    ? "Save changes"
    : "Put on sale";

  return (
    <div className="min-h-screen">
      <SiteHeader
        back={editId ? "/dashboard" : "/home"}
        title={editId ? "Edit listing" : "Sell an item"}
      />

      <main className="mx-auto max-w-2xl px-4 pb-32 pt-6 md:pb-12">
        <h1 className="hidden text-3xl font-bold md:block">
          {editId ? "Edit listing" : "Sell an item"}
        </h1>

        {hasDraft && (
          <p className="mb-4 flex flex-wrap items-center gap-x-3 rounded-lg bg-marigold-soft p-3 md:mt-4">
            Your unfinished listing is back. Photos need to be added again.
            <button
              type="button"
              onClick={() => {
                clearDraft();
                setFormData(EMPTY_FORM);
              }}
              className="link"
            >
              Start over
            </button>
          </p>
        )}

        {isLoadingEditData ? (
          <p role="status" className="mt-6 text-muted">
            Loading your listing...
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6 md:mt-6">
            <section className="panel p-4 sm:p-6">
              <PhotoPicker photos={photos} onChange={setPhotos} disabled={isSubmitting} />
              {photos.length === 0 && (
                <p className="hint">Show the whole item first, then any marks or damage.</p>
              )}
            </section>

            <section className="panel space-y-5 p-4 sm:p-6">
              <Field label="What are you selling?">
                <input
                  type="text"
                  name="title"
                  value={formData.title}
                  onChange={handleChange}
                  placeholder="Hero Sprint cycle, 21 gears"
                  maxLength={120}
                  required
                  className="field"
                />
              </Field>

              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Price (₹)" hint="Buyers can offer a different price.">
                  <input
                    type="number"
                    inputMode="numeric"
                    name="price"
                    value={formData.price}
                    onChange={handleChange}
                    min="1"
                    max="1000000"
                    step="1"
                    required
                    className="field text-xl font-bold"
                  />
                </Field>
                <Field label="Category">
                  <select
                    name="category"
                    value={formData.category}
                    onChange={handleChange}
                    required
                    className="field"
                  >
                    <option value="">Choose one</option>
                    {CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Condition">
                  <select
                    name="condition"
                    value={formData.condition}
                    onChange={handleChange}
                    required
                    className="field"
                  >
                    <option value="">Choose one</option>
                    {CONDITIONS.map((condition) => (
                      <option key={condition} value={condition}>
                        {condition}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Pickup place">
                  <select
                    name="hostel"
                    value={PICKUP_POINTS.includes(formData.hostel) ? formData.hostel : ""}
                    onChange={handleChange}
                    required
                    className="field"
                  >
                    <option value="">Choose one</option>
                    {PICKUP_POINTS.map((point) => (
                      <option key={point} value={point}>
                        {point}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              <Field label="Description">
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleChange}
                  rows={5}
                  placeholder="How old is it? Does everything work? What is included?"
                  required
                  className="field"
                />
              </Field>
            </section>

            <section className="panel space-y-5 p-4 sm:p-6">
              <Field
                label="Contact for the buyer (optional)"
                hint="Shown only to the buyer, after you both agree on a deal."
              >
                <input
                  type="text"
                  name="contact"
                  value={formData.contact}
                  onChange={handleChange}
                  placeholder="WhatsApp number"
                  maxLength={200}
                  className="field"
                />
              </Field>
              <Field
                label="Search words (optional)"
                hint="Words a buyer might type, separated by commas."
              >
                <input
                  type="text"
                  name="tags"
                  value={formData.tags}
                  onChange={handleChange}
                  placeholder="bicycle, gear cycle, MA 101"
                  className="field"
                />
              </Field>
            </section>

            <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:static md:border-0 md:bg-transparent md:p-0">
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn btn-primary min-h-12 w-full text-lg"
              >
                {submitLabel}
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}

export default function SellPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <SellPageContent />
    </Suspense>
  );
}