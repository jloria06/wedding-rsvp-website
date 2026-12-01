import { createContext, useContext, type Dispatch, type SetStateAction } from "react";
import { imageFramingKey, type ImageFraming, type ImageSection } from "../lib/imageFraming";
import { ImagePositionButton } from "./ImagePositionButton";
import { useEffect, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";

import { WeddingImage } from "../components/WeddingImage";
import { ApiError, apiAssetUrl } from "../lib/api";
import { defaultWeddingContent, type WeddingContent } from "../types/content";
import { getAdministratorContent, updateAdministratorContent, uploadAdministratorMedia } from "./api";
import { GalleryEditor } from "./GalleryEditor";
import type { AdminRole } from "./types";

const giftKeys = ["gcash", "maya", "bank"] as const;

const contentTabs = [
  ["settings", "Settings"],
  ["images", "Images"],
  ["gallery", "Gallery"],
  ["venues", "Venues"],
  ["story", "Story"],
  ["moments", "Moments"],
  ["entourage", "Entourage"],
  ["gifts", "Gifts"],
  ["features", "Features"],
] as const;
type ContentTab = (typeof contentTabs)[number][0];

export function ContentManagement({
  accessToken,
  role,
  initialSection = "settings",
}: {
  accessToken: string;
  role: AdminRole;
  initialSection?: ContentTab;
}) {
  const [content, setContent] = useState<WeddingContent>(defaultWeddingContent);
  const [activeSection, setActiveSection] = useState<ContentTab>(initialSection);
  const [isLoading, setIsLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingHeroImages, setIsUploadingHeroImages] = useState(false);
  const [heroUploadError, setHeroUploadError] = useState("");
  const [uploadingStoryIndex, setUploadingStoryIndex] = useState<number | null>(null);
  const [isUploadingGallery, setIsUploadingGallery] = useState(false);
  const [storyUploadError, setStoryUploadError] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [activeEntourageGroup, setActiveEntourageGroup] = useState(0);
  const canManage = role !== "viewer";
  const supportsImageFraming = content.imageFraming !== undefined;

  useEffect(() => {
    setActiveSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setHasLoaded(false);
    setErrorMessage("");
    getAdministratorContent(accessToken)
      .then((response) => {
        if (!active) return;
        setContent(response.content);
        setHasLoaded(true);
      })
      .catch((error) => { if (active) setErrorMessage(error instanceof ApiError ? error.message : "Wedding content could not be loaded."); })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, [accessToken]);

  function updateClosingImage(closingImage: string) {
    setContent((current) => {
      const imageFraming = { ...current.imageFraming };
      if (current.closingImage !== closingImage) {
        delete imageFraming[imageFramingKey("closing", current.closingImage ?? "")];
      }
      return { ...current, closingImage, imageFraming };
    });
  }

  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!hasLoaded || !canManage) return;
    setIsSaving(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const response = await updateAdministratorContent(accessToken, content);
      setContent(response.content);      setSuccessMessage("Wedding website content saved successfully.");
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : "Wedding content could not be saved.");
    } finally { setIsSaving(false); }
  }

  async function addHeroImages(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const files = Array.from(event.target.files ?? []);
    if (!files.length) return;
    setIsUploadingHeroImages(true);
    setHeroUploadError("");
    const uploadedImages: string[] = [];
    try {
      for (const file of files) {
        const response = await uploadAdministratorMedia(accessToken, file, supportsImageFraming);
        uploadedImages.push(response.url);
      }
      setContent((current) => ({...current, heroImages:[...current.heroImages, ...uploadedImages]}));
    } catch (error) {
      if (uploadedImages.length) {
        setContent((current) => ({...current, heroImages:[...current.heroImages, ...uploadedImages]}));
      }
      setHeroUploadError(error instanceof ApiError ? error.message : "One or more hero images could not be uploaded.");
    } finally {
      setIsUploadingHeroImages(false);
      event.target.value = "";
    }
  }

  function updateStoryImages(storyIndex: number, images: string[]): void {
    setContent((current) => ({...current, storyItems:current.storyItems.map((item, index) => index === storyIndex ? {...item, image:images[0] ?? item.image, images} : item)}));
  }

  async function addStoryImages(storyIndex: number, event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const files = Array.from(event.target.files ?? []);
    if (!files.length) return;
    setUploadingStoryIndex(storyIndex);
    setStoryUploadError("");
    const uploadedImages: string[] = [];
    try {
      for (const file of files) {
        const response = await uploadAdministratorMedia(accessToken, file, supportsImageFraming);
        uploadedImages.push(response.url);
      }
    } catch (error) {
      setStoryUploadError(error instanceof ApiError ? error.message : "One or more story images could not be uploaded.");
    } finally {
      if (uploadedImages.length) {
        setContent((current) => ({...current, storyItems:current.storyItems.map((item, index) => index === storyIndex ? {...item, images:[...(item.images?.length ? item.images : [item.image]), ...uploadedImages]} : item)}));
      }
      setUploadingStoryIndex(null);
      event.target.value = "";
    }
  }

  if (isLoading) return <p className="admin-table-message">Loading wedding content...</p>;
  if (!hasLoaded) return <p className="admin-error" role="alert">{errorMessage}</p>;

  return (
    <section className="admin-guests admin-content" aria-labelledby="content-management-title">
      <div className="admin-section-heading"><div><p className="admin-status-label">Content manager</p><h2 id="content-management-title">Wedding content</h2><p>Manage every public website section from one place.</p></div></div>
      {errorMessage ? <p className="admin-error" role="alert">{errorMessage}</p> : null}
      {successMessage ? <p className="admin-success" role="status">{successMessage}</p> : null}
      <ImageFramingContext.Provider value={{ content, setContent }}>
      <form className="admin-content-form" onSubmit={save}>
        <nav className="admin-content-tabs" aria-label="Wedding content sections">
          {contentTabs.map(([key, label]) => (
            <button
              className={activeSection === key ? "is-active" : ""}
              type="button"
              aria-current={activeSection === key ? "page" : undefined}
              onClick={() => setActiveSection(key)}
              key={key}
            >
              {label}
            </button>
          ))}
        </nav>

        {activeSection === "settings" ? (
        <ContentSection title="Wedding settings">
          <div className="admin-form-grid"><label>Wedding date and time<input type="datetime-local" value={content.weddingDateIso.slice(0, 16)} onChange={(event) => setContent({...content, weddingDateIso:`${event.target.value}:00+08:00`})} disabled={!canManage} required /></label><label>Displayed wedding date<input value={content.weddingDateDisplay} onChange={(event) => setContent({...content, weddingDateDisplay:event.target.value})} disabled={!canManage} required /></label><label>RSVP deadline<input type="date" value={content.rsvpDeadline} onChange={(event) => setContent({...content, rsvpDeadline:event.target.value})} disabled={!canManage} /></label><label>Displayed RSVP deadline<input value={content.rsvpDeadlineDisplay} onChange={(event) => setContent({...content, rsvpDeadlineDisplay:event.target.value})} disabled={!canManage} required /></label><label>RSVP availability<select value={content.rsvpMode} onChange={(event) => setContent({...content, rsvpMode:event.target.value as WeddingContent["rsvpMode"]})} disabled={!canManage}><option value="automatic">Automatic by deadline</option><option value="open">Always open</option><option value="closed">Closed</option></select></label><label>Closed message<textarea rows={3} value={content.rsvpClosedMessage} onChange={(event) => setContent({...content, rsvpClosedMessage:event.target.value})} disabled={!canManage} maxLength={300} required /></label></div>
          <p className="admin-rsvp-setting-note">Automatic mode stays open through the selected deadline using Asia/Manila time. Always open and Closed override the date.</p>
        </ContentSection>
        ) : null}

        {activeSection === "images" ? (
        <ContentSection title="Website images">
          <p className="admin-content-help">JPEG, PNG, or WebP, up to 5 MB. Uploading replaces the selected image after you save the website content.</p>
          <div className="admin-media-grid">
            <ImageField placement="cover" section="cover" label="Invitation background" value={content.coverImage} accessToken={accessToken} disabled={!canManage} onChange={(coverImage) => setContent({...content, coverImage})} />
            <ImageField placement="portrait" section="portrait" label="Invitation portrait" value={content.portraitImage} accessToken={accessToken} disabled={!canManage} onChange={(portraitImage) => setContent({...content, portraitImage})} />
          </div>
          <fieldset><legend>Opening hero slideshow</legend><p className="admin-content-help">Add as many slideshow images as needed. You can select several files at once.</p><div className="admin-media-grid">{content.heroImages.map((image, index) => <ImageField placement="hero" section="hero" key={`${image}-${index}`} label={`Hero image ${index + 1}`} value={image} accessToken={accessToken} disabled={!canManage} onChange={(value) => setContent({...content, heroImages:content.heroImages.map((entry, entryIndex) => entryIndex === index ? value : entry)})} onRemove={content.heroImages.length > 1 ? () => setContent({...content, heroImages:content.heroImages.filter((_, entryIndex) => entryIndex !== index)}) : undefined} />)}</div>{canManage ? <label className="admin-media-add">{isUploadingHeroImages ? "Uploading images..." : "Add images"}<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={addHeroImages} disabled={isUploadingHeroImages} /></label> : null}{heroUploadError ? <p className="admin-media-error" role="alert">{heroUploadError}</p> : null}</fieldset>
          {supportsImageFraming && <fieldset><legend>Dress code guide</legend>
            <ImageField placement="dress" section="dress" label="Dress code guide"
              value={content.dressCodeImage || "/images/wedding-attire-guide.png"}
              accessToken={accessToken} disabled={!canManage}
              onChange={(dressCodeImage) => setContent((current) => ({ ...current, dressCodeImage }))} />
          </fieldset>}
          {content.closingImage !== undefined && (
            <fieldset>
              <legend>Closing section</legend>
              <ImageField placement="closing" section="closing" label="Closing background"
                value={content.closingImage}
                accessToken={accessToken} disabled={!canManage}
                onChange={updateClosingImage}
                onRemove={content.closingImage ? () => updateClosingImage("") : undefined} />
            </fieldset>
          )}
          <fieldset><legend>Full-width divider backgrounds</legend><div className="admin-media-grid">{content.dividerImages.map((image, index) => <ImageField placement={"divider-" + index} section="divider" key={index} label={`Divider image ${index + 1}`} value={image} accessToken={accessToken} disabled={!canManage} onChange={(value) => setContent({...content, dividerImages:content.dividerImages.map((entry, entryIndex) => entryIndex === index ? value : entry)})} />)}</div></fieldset>
        </ContentSection>
        ) : null}

        {activeSection === "gallery" ? (
          <GalleryEditor
            accessToken={accessToken}
            canManage={canManage}
            content={content}
            setContent={setContent}
            onUploadingChange={setIsUploadingGallery}
          />
        ) : null}

        {activeSection === "venues" ? (
        <ContentSection title="Venues">
          {(["ceremony", "reception"] as const).map((key) => <fieldset key={key}><legend>{key}</legend><ImageField placement={key} section="venue" label={`${key} background`} value={content[key].image} accessToken={accessToken} disabled={!canManage} onChange={(image) => setContent({...content, [key]:{...content[key], image}})} /><div className="admin-form-grid"><label>Name<input value={content[key].name} onChange={(event) => setContent({...content, [key]:{...content[key], name:event.target.value}})} disabled={!canManage} required /></label><label>Time<input value={content[key].time} onChange={(event) => setContent({...content, [key]:{...content[key], time:event.target.value}})} disabled={!canManage} required /></label><label>Address<input value={content[key].address} onChange={(event) => setContent({...content, [key]:{...content[key], address:event.target.value}})} disabled={!canManage} required /></label><label>Google Maps URL<input type="url" value={content[key].mapUrl} onChange={(event) => setContent({...content, [key]:{...content[key], mapUrl:event.target.value}})} disabled={!canManage} required /></label></div></fieldset>)}
        </ContentSection>
        ) : null}

        {activeSection === "moments" ? (
        <ContentSection title="Our Moments video">
          <label className="admin-checkbox">
            <input type="checkbox" checked={content.features.moments ?? false} disabled={!canManage}
              onChange={(event) => {
                const moments = event.target.checked;
                setContent((current) => ({ ...current, features: { ...current.features, moments } }));
              }} />
            Show video on the wedding website
          </label>
          <p className="admin-content-help">Paste a YouTube watch, share, Shorts, Live, or embed URL. The public website updates after you save.</p>
          <label>YouTube video URL<input type="url" value={content.momentsVideoUrl} onChange={(event) => setContent({...content, momentsVideoUrl:event.target.value})} disabled={!canManage} placeholder="https://www.youtube.com/watch?v=..." maxLength={500} required /></label>
        </ContentSection>
        ) : null}

        {activeSection === "story" ? (
        <ContentSection title="Our Story">
          <label>Section heading<textarea rows={2} value={content.storyHeading} onChange={(event) => setContent({...content, storyHeading:event.target.value})} disabled={!canManage} /></label>
          {content.storyItems.map((item, index) => { const storyImages = item.images?.length ? item.images : [item.image]; return <fieldset key={index}><legend>Story {index + 1}</legend><p className="admin-content-help">These photos rotate every five seconds on the public website.</p><div className="admin-media-grid">{storyImages.map((image, imageIndex) => <ImageField placement={"story-" + index} section="story" key={`${image}-${imageIndex}`} label={`Story ${index + 1} photo ${imageIndex + 1}`} value={image} accessToken={accessToken} disabled={!canManage} onChange={(value) => updateStoryImages(index, storyImages.map((entry, entryIndex) => entryIndex === imageIndex ? value : entry))} onRemove={storyImages.length > 1 ? () => updateStoryImages(index, storyImages.filter((_, entryIndex) => entryIndex !== imageIndex)) : undefined} />)}</div>{canManage ? <label className="admin-media-add">{uploadingStoryIndex === index ? "Uploading photos..." : "Add story photos"}<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => addStoryImages(index, event)} disabled={uploadingStoryIndex !== null} /></label> : null}<div className="admin-form-grid"><label>Eyebrow<input value={item.eyebrow} onChange={(event) => setContent({...content, storyItems:content.storyItems.map((entry, entryIndex) => entryIndex === index ? {...entry, eyebrow:event.target.value} : entry)})} disabled={!canManage} /></label><label>Title<input value={item.title} onChange={(event) => setContent({...content, storyItems:content.storyItems.map((entry, entryIndex) => entryIndex === index ? {...entry, title:event.target.value} : entry)})} disabled={!canManage} required /></label></div><label>Story text<textarea rows={3} value={item.body} onChange={(event) => setContent({...content, storyItems:content.storyItems.map((entry, entryIndex) => entryIndex === index ? {...entry, body:event.target.value} : entry)})} disabled={!canManage} required /></label></fieldset>; })}
          {storyUploadError ? <p className="admin-media-error" role="alert">{storyUploadError}</p> : null}
        </ContentSection>
        ) : null}

        {activeSection === "entourage" ? (
        <ContentSection title="Entourage">
          <p className="admin-content-help">Choose a group, then add each person using separate role and name fields. Changes are published after you save.</p>
          <div className="admin-entourage-tabs" role="tablist" aria-label="Entourage groups">
            {content.entourageGroups.map((group, index) => (
              <button
                className={activeEntourageGroup === index ? "is-active" : ""}
                type="button"
                role="tab"
                aria-selected={activeEntourageGroup === index}
                onClick={() => setActiveEntourageGroup(index)}
                key={index}
              >
                {group.title.trim() || `Group ${index + 1}`}
              </button>
            ))}
            {canManage ? (
              <button
                className="admin-entourage-tab-add"
                type="button"
                onClick={() => {
                  const newIndex = content.entourageGroups.length;
                  setContent({...content, entourageGroups:[...content.entourageGroups, {title:`Group ${newIndex + 1}`, people:[]}]});
                  setActiveEntourageGroup(newIndex);
                }}
              >
                + Add group
              </button>
            ) : null}
          </div>

          {content.entourageGroups.length > 0 ? content.entourageGroups.map((group, groupIndex) => groupIndex === activeEntourageGroup ? (
            <fieldset className="admin-entourage-panel" role="tabpanel" key={groupIndex}>
              <legend>{group.title.trim() || `Group ${groupIndex + 1}`}</legend>
              <div className="admin-entourage-group-heading">
                <label>
                  Group title
                  <input
                    value={group.title}
                    onChange={(event) => setContent({...content, entourageGroups:content.entourageGroups.map((entry, index) => index === groupIndex ? {...entry, title:event.target.value} : entry)})}
                    disabled={!canManage}
                    placeholder="Principal Sponsors"
                    required
                  />
                </label>
                {canManage ? <button className="admin-content-remove" type="button" onClick={() => { setContent({...content, entourageGroups:content.entourageGroups.filter((_, index) => index !== groupIndex)}); setActiveEntourageGroup(Math.max(0, groupIndex - 1)); }}>Remove group</button> : null}
              </div>

              <div className="admin-entourage-people">
                {group.people.map((person, personIndex) => (
                  <div className="admin-entourage-person" key={personIndex}>
                    <label>
                      Role
                      <input
                        value={person.role}
                        onChange={(event) => setContent({...content, entourageGroups:content.entourageGroups.map((entry, index) => index === groupIndex ? {...entry, people:entry.people.map((member, memberIndex) => memberIndex === personIndex ? {...member, role:event.target.value} : member)} : entry)})}
                        disabled={!canManage}
                        placeholder="Maid of Honor"
                      />
                    </label>
                    <label>
                      Name
                      <input
                        value={person.name}
                        onChange={(event) => setContent({...content, entourageGroups:content.entourageGroups.map((entry, index) => index === groupIndex ? {...entry, people:entry.people.map((member, memberIndex) => memberIndex === personIndex ? {...member, name:event.target.value} : member)} : entry)})}
                        disabled={!canManage}
                        placeholder="Full name"
                        required
                      />
                    </label>
                    {canManage ? <button className="admin-entourage-person-remove" type="button" aria-label={`Remove ${person.name || `person ${personIndex + 1}`}`} onClick={() => setContent({...content, entourageGroups:content.entourageGroups.map((entry, index) => index === groupIndex ? {...entry, people:entry.people.filter((_, memberIndex) => memberIndex !== personIndex)} : entry)})}>Remove</button> : null}
                  </div>
                ))}
                {group.people.length === 0 ? <p className="admin-entourage-empty">No people have been added to this group.</p> : null}
              </div>
              {canManage ? <button className="admin-content-add" type="button" onClick={() => setContent({...content, entourageGroups:content.entourageGroups.map((entry, index) => index === groupIndex ? {...entry, people:[...entry.people, {role:"", name:""}]} : entry)})}>+ Add person</button> : null}
            </fieldset>
          ) : null) : <p className="admin-entourage-empty">No entourage groups yet. Select <strong>Add group</strong> to begin.</p>}
        </ContentSection>
        ) : null}
        {activeSection === "gifts" ? (
        <ContentSection title="Gift details">
          {giftKeys.map((key) => { const method = content.gift[key]; return <fieldset key={key}><legend>{method.title}</legend><label className="admin-checkbox"><input type="checkbox" checked={method.enabled} onChange={(event) => setContent({...content, gift:{...content.gift, [key]:{...method, enabled:event.target.checked}}})} disabled={!canManage} />Show this gift method</label><ImageField label={`${method.title} QR code`} value={method.qr} accessToken={accessToken} disabled={!canManage} onChange={(qr) => setContent({...content, gift:{...content.gift, [key]:{...method, qr}}})} /><div className="admin-form-grid"><label>Title<input value={method.title} onChange={(event) => setContent({...content, gift:{...content.gift, [key]:{...method, title:event.target.value}}})} disabled={!canManage} required /></label><label>Account owner<input value={method.owner} onChange={(event) => setContent({...content, gift:{...content.gift, [key]:{...method, owner:event.target.value}}})} disabled={!canManage} /></label><label>Account number/details<input value={method.account} onChange={(event) => setContent({...content, gift:{...content.gift, [key]:{...method, account:event.target.value}}})} disabled={!canManage} /></label></div><label>Additional details<textarea rows={3} value={method.details.join("\n")} onChange={(event) => setContent({...content, gift:{...content.gift, [key]:{...method, details:event.target.value.split("\n").filter(Boolean)}}})} disabled={!canManage} /></label></fieldset>; })}
        </ContentSection>
        ) : null}

        {activeSection === "features" ? (
        <ContentSection title="Feature switches">
          <div className="admin-feature-switches">{Object.entries(content.features).filter(([key]) => key !== "moments").map(([key, enabled]) => <label className="admin-checkbox" key={key}><input type="checkbox" checked={enabled} onChange={(event) => setContent({...content, features:{...content.features, [key]:event.target.checked}})} disabled={!canManage} />Show {key} section</label>)}</div>
        </ContentSection>
        ) : null}

        {canManage ? <div className="admin-content-save"><span>Changes across every tab are saved together.</span><button type="submit" disabled={isSaving || isUploadingHeroImages || uploadingStoryIndex !== null || isUploadingGallery}>{isSaving ? "Saving..." : "Save website content"}</button></div> : null}
      </form>
      </ImageFramingContext.Provider>
    </section>
  );
}

function ContentSection({ title, children }: { title: string; children: ReactNode }) {
  return <section className="admin-content-card"><h3>{title}</h3>{children}</section>;
}

const ImageFramingContext = createContext<{
  content: WeddingContent;
  setContent: Dispatch<SetStateAction<WeddingContent>>;
} | null>(null);

function ImageField({ label, value, accessToken, disabled, onChange, onRemove, placement, section }: { placement?: string; section?: ImageSection; label: string; value: string; accessToken: string; disabled: boolean; onChange: (value: string) => void; onRemove?: () => void }) {
  const editor = useContext(ImageFramingContext);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function upload(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    if (!file) return;
    setErrorMessage("");
    setIsUploading(true);
    try {
      const response = await uploadAdministratorMedia(accessToken, file, Boolean(section && editor?.content.imageFraming !== undefined));
      onChange(response.url);
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : "The image could not be uploaded.");
    } finally {
      setIsUploading(false);
      event.target.value = "";
    }
  }

  const key = placement ? imageFramingKey(placement, value) : "";
  function savePosition(framing: ImageFraming | undefined) {
    editor?.setContent((current) => {
      const imageFraming = { ...current.imageFraming };
      if (framing) imageFraming[key] = framing;
      else delete imageFraming[key];
      return { ...current, imageFraming };
    });
  }

  return <div className="admin-media-field"><span>{label}</span>{value ? (
      section ? (
        <WeddingImage src={apiAssetUrl(value)} alt={label + " preview"} />
      ) : (
        <img className="admin-media-qr" src={apiAssetUrl(value)} alt={label + " preview"} loading="lazy" decoding="async" />
      )
    ) : <div className="admin-media-empty">No image uploaded</div>}<div className="admin-media-actions"><label className="admin-media-button">{isUploading ? "Uploading..." : "Choose image"}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={upload} disabled={disabled || isUploading} /></label>{value && section && !disabled && editor?.content.imageFraming !== undefined && <ImagePositionButton
    url={value} accessToken={accessToken} label={label} section={section} value={editor?.content.imageFraming?.[key]} onSave={savePosition} />}
    {onRemove && !disabled ? <button className="admin-media-remove" type="button" onClick={onRemove}>Remove</button> : null}</div>{errorMessage ? <small className="admin-media-error" role="alert">{errorMessage}</small> : null}</div>;
}
