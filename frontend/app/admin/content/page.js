"use client";
import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api";
import { StatusBadge, CsvExportButton } from "@/components/admin";
import styles from "../admin.module.css";

export default function AdminContentPage() {
  const [activeTab, setActiveTab] = useState("cms"); // cms | inquiries | newsletter
  const [toast, setToast] = useState("");
  const [saving, setSaving] = useState(false);

  // CMS State
  const [content, setContent] = useState(null);

  // Inquiries State
  const [inquiries, setInquiries] = useState([]);
  const [inquiryFilter, setInquiryFilter] = useState("all");
  const [inquirySearch, setInquirySearch] = useState("");
  const [selectedInquiry, setSelectedInquiry] = useState(null);
  const [inquiryNotes, setInquiryNotes] = useState("");

  // Newsletter State
  const [subscribers, setSubscribers] = useState([]);
  const [subSearch, setSubSearch] = useState("");

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  useEffect(() => {
    let active = true;
    api.getAdminContent().then((res) => {
      if (active && res?.success && res.data) setContent(res.data);
    });
    return () => {
      active = false;
    };
  }, []);

  const loadInquiries = useCallback(async () => {
    const params = {};
    if (inquiryFilter !== "all") params.status = inquiryFilter;
    if (inquirySearch.trim()) params.search = inquirySearch.trim();
    const res = await api.getInquiries(params);
    if (res?.success) setInquiries(res.data || []);
  }, [inquiryFilter, inquirySearch]);

  useEffect(() => {
    let active = true;
    const params = {};
    if (inquiryFilter !== "all") params.status = inquiryFilter;
    if (inquirySearch.trim()) params.search = inquirySearch.trim();
    api.getInquiries(params).then((res) => {
      if (active && res?.success) setInquiries(res.data || []);
    });
    return () => {
      active = false;
    };
  }, [inquiryFilter, inquirySearch]);

  useEffect(() => {
    let active = true;
    const params = {};
    if (subSearch.trim()) params.search = subSearch.trim();
    api.getNewsletterSubscribers(params).then((res) => {
      if (active && res?.success) setSubscribers(res.data || []);
    });
    return () => {
      active = false;
    };
  }, [subSearch]);

  const handleSaveCms = async (e) => {
    e.preventDefault();
    if (!content) return;
    setSaving(true);
    const res = await api.updateAdminContent(content);
    setSaving(false);
    if (res?.success) {
      if (res.data) setContent(res.data);
      showToast("Homepage & announcement CMS saved to MongoDB ✓");
    } else {
      showToast(res?.error?.message || "Failed to save CMS content.");
    }
  };

  const handleUpdateInquiry = async (status) => {
    if (!selectedInquiry) return;
    setSaving(true);
    const res = await api.updateInquiryStatus(selectedInquiry._id, {
      status,
      adminNotes: inquiryNotes,
    });
    setSaving(false);
    if (res?.success) {
      setSelectedInquiry(res.data);
      await loadInquiries();
      showToast(`Inquiry marked as "${status}" ✓`);
    }
  };

  return (
    <div style={{ display: "flex", gap: "1.25rem", alignItems: "flex-start" }}>
      {toast && <div className={styles.toastNotice}>{toast}</div>}

      <div style={{ flex: 1, minWidth: 0 }} className={styles.pageWrapper}>
        <div className={styles.pageHeader}>
          <div>
            <h1 className={styles.title}>Store Content, Inquiries &amp; Newsletter</h1>
            <p className={styles.subtitle}>
              Edit homepage hero/announcement banner without code, respond to contact inquiries, and manage subscribers.
            </p>
          </div>
          {activeTab === "newsletter" && (
            <CsvExportButton
              headers={["Email", "Status", "Source", "Subscribed Date"]}
              rows={subscribers.map((s) => [
                s.email,
                s.status,
                s.source,
                new Date(s.createdAt).toLocaleDateString("en-IN"),
              ])}
              filename={`newsletter-subscribers-${new Date().toISOString().slice(0, 10)}.csv`}
              label="⬇ Export Subscribers CSV"
            />
          )}
        </div>

        <div className={styles.tabsBar}>
          <button
            type="button"
            className={`${styles.pillTab} ${activeTab === "cms" ? styles.pillTabActive : ""}`}
            onClick={() => setActiveTab("cms")}
          >
            Homepage &amp; Announcements CMS
          </button>
          <button
            type="button"
            className={`${styles.pillTab} ${activeTab === "inquiries" ? styles.pillTabActive : ""}`}
            onClick={() => setActiveTab("inquiries")}
          >
            Customer Inquiries ({inquiries.length})
          </button>
          <button
            type="button"
            className={`${styles.pillTab} ${activeTab === "newsletter" ? styles.pillTabActive : ""}`}
            onClick={() => setActiveTab("newsletter")}
          >
            Newsletter Subscribers ({subscribers.length})
          </button>
        </div>

        {/* TAB 1: Homepage CMS */}
        {activeTab === "cms" && content && (
          <form onSubmit={handleSaveCms}>
            <div className={styles.settingsCard}>
              <h2 className={styles.settingsSection}>Announcement Bar</h2>
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Announcement Banner Text</label>
                <input
                  className={styles.formInput}
                  value={content.announcementText || ""}
                  onChange={(e) => setContent({ ...content, announcementText: e.target.value })}
                />
              </div>
              <label className={styles.checkboxLabel} style={{ marginTop: "0.75rem" }}>
                <input
                  type="checkbox"
                  checked={content.announcementActive !== false}
                  onChange={(e) => setContent({ ...content, announcementActive: e.target.checked })}
                />
                Show top announcement bar on storefront
              </label>
            </div>

            <div className={styles.settingsCard}>
              <h2 className={styles.settingsSection}>Homepage Hero Section</h2>
              <div className={styles.formGrid2}>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Eyebrow Label</label>
                  <input
                    className={styles.formInput}
                    value={content.heroEyebrow || ""}
                    onChange={(e) => setContent({ ...content, heroEyebrow: e.target.value })}
                  />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Hero Image URL</label>
                  <input
                    className={styles.formInput}
                    value={content.heroImage || ""}
                    onChange={(e) => setContent({ ...content, heroImage: e.target.value })}
                  />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Hero Heading (use new line for line break)</label>
                  <textarea
                    rows={2}
                    className={styles.formInput}
                    value={content.heroHeading || ""}
                    onChange={(e) => setContent({ ...content, heroHeading: e.target.value })}
                  />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Hero Description</label>
                  <textarea
                    rows={2}
                    className={styles.formInput}
                    value={content.heroDescription || ""}
                    onChange={(e) => setContent({ ...content, heroDescription: e.target.value })}
                  />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Primary CTA Label</label>
                  <input
                    className={styles.formInput}
                    value={content.heroPrimaryCtaLabel || ""}
                    onChange={(e) => setContent({ ...content, heroPrimaryCtaLabel: e.target.value })}
                  />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Primary CTA Route</label>
                  <input
                    className={styles.formInput}
                    value={content.heroPrimaryCtaHref || ""}
                    onChange={(e) => setContent({ ...content, heroPrimaryCtaHref: e.target.value })}
                  />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Secondary CTA Label</label>
                  <input
                    className={styles.formInput}
                    value={content.heroSecondaryCtaLabel || ""}
                    onChange={(e) => setContent({ ...content, heroSecondaryCtaLabel: e.target.value })}
                  />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Secondary CTA Route</label>
                  <input
                    className={styles.formInput}
                    value={content.heroSecondaryCtaHref || ""}
                    onChange={(e) => setContent({ ...content, heroSecondaryCtaHref: e.target.value })}
                  />
                </div>
              </div>
            </div>

            <div className={styles.settingsCard}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap", marginBottom: "0.85rem" }}>
                <h2 className={styles.settingsSection} style={{ margin: 0, borderBottom: "none", paddingBottom: 0 }}>
                  Promotional Banners ({(content.promoBanners || []).length})
                </h2>
                <button
                  type="button"
                  className={styles.btnSmall}
                  onClick={() =>
                    setContent({
                      ...content,
                      promoBanners: [
                        ...(content.promoBanners || []),
                        { title: "", subtitle: "", ctaLabel: "Shop Now", ctaHref: "/shop", imageUrl: "", isActive: true },
                      ],
                    })
                  }
                >
                  + Add Promo Banner
                </button>
              </div>
              {(content.promoBanners || []).length === 0 ? (
                <p className={styles.formHint}>
                  No secondary promo banners configured. Click &ldquo;Add Promo Banner&rdquo; to publish a seasonal campaign slot.
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                  {(content.promoBanners || []).map((banner, idx) => (
                    <div key={idx} className={styles.bannerRowCard}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
                        <strong style={{ fontSize: "0.84rem", color: "var(--admin-primary)" }}>Banner #{idx + 1}</strong>
                        <div className={styles.actionGroup}>
                          <label className={styles.checkboxLabel}>
                            <input
                              type="checkbox"
                              checked={banner.isActive !== false}
                              onChange={(e) => {
                                const next = [...(content.promoBanners || [])];
                                next[idx] = { ...banner, isActive: e.target.checked };
                                setContent({ ...content, promoBanners: next });
                              }}
                            />
                            Active
                          </label>
                          <button
                            type="button"
                            className={`${styles.btnSmall} ${styles.btnDanger}`}
                            onClick={() => {
                              const next = (content.promoBanners || []).filter((_, i) => i !== idx);
                              setContent({ ...content, promoBanners: next });
                            }}
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                      <div className={styles.formGrid2}>
                        <div className={styles.formGroup}>
                          <label className={styles.formLabel}>Banner Title</label>
                          <input
                            className={styles.formInput}
                            value={banner.title || ""}
                            onChange={(e) => {
                              const next = [...(content.promoBanners || [])];
                              next[idx] = { ...banner, title: e.target.value };
                              setContent({ ...content, promoBanners: next });
                            }}
                          />
                        </div>
                        <div className={styles.formGroup}>
                          <label className={styles.formLabel}>Subtitle</label>
                          <input
                            className={styles.formInput}
                            value={banner.subtitle || ""}
                            onChange={(e) => {
                              const next = [...(content.promoBanners || [])];
                              next[idx] = { ...banner, subtitle: e.target.value };
                              setContent({ ...content, promoBanners: next });
                            }}
                          />
                        </div>
                        <div className={styles.formGroup}>
                          <label className={styles.formLabel}>CTA Label</label>
                          <input
                            className={styles.formInput}
                            value={banner.ctaLabel || ""}
                            onChange={(e) => {
                              const next = [...(content.promoBanners || [])];
                              next[idx] = { ...banner, ctaLabel: e.target.value };
                              setContent({ ...content, promoBanners: next });
                            }}
                          />
                        </div>
                        <div className={styles.formGroup}>
                          <label className={styles.formLabel}>CTA Route</label>
                          <input
                            className={styles.formInput}
                            value={banner.ctaHref || ""}
                            onChange={(e) => {
                              const next = [...(content.promoBanners || [])];
                              next[idx] = { ...banner, ctaHref: e.target.value };
                              setContent({ ...content, promoBanners: next });
                            }}
                          />
                        </div>
                        <div className={styles.formGroup} style={{ gridColumn: "1 / -1" }}>
                          <label className={styles.formLabel}>Banner Image URL</label>
                          <input
                            className={styles.formInput}
                            value={banner.imageUrl || ""}
                            onChange={(e) => {
                              const next = [...(content.promoBanners || [])];
                              next[idx] = { ...banner, imageUrl: e.target.value };
                              setContent({ ...content, promoBanners: next });
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className={styles.settingsCard}>
              <h2 className={styles.settingsSection}>Featured Merchandising Slugs</h2>
              <div className={styles.formGrid2}>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Featured Product Slugs (comma-separated)</label>
                  <input
                    className={styles.formInput}
                    value={(content.featuredProductSlugs || []).join(", ")}
                    onChange={(e) =>
                      setContent({
                        ...content,
                        featuredProductSlugs: e.target.value
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="bamboo-crew-tee, hemp-relax-shorts"
                  />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Featured Category Slugs (comma-separated)</label>
                  <input
                    className={styles.formInput}
                    value={(content.featuredCategorySlugs || []).join(", ")}
                    onChange={(e) =>
                      setContent({
                        ...content,
                        featuredCategorySlugs: e.target.value
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="bamboo-tshirts, mens-innerwear"
                  />
                </div>
              </div>
            </div>

            <div className={styles.settingsSaveRow}>
              <button type="submit" className={styles.btnPrimary} disabled={saving}>
                {saving ? "Saving Content…" : "Publish Storefront Content"}
              </button>
            </div>
          </form>
        )}

        {/* TAB 2: Customer Inquiries */}
        {activeTab === "inquiries" && (
          <>
            <div className={styles.filterRow}>
              <input
                type="search"
                className={styles.searchInput}
                placeholder="Search inquiry subject, name, email…"
                value={inquirySearch}
                onChange={(e) => setInquirySearch(e.target.value)}
              />
              <select
                className={styles.filterSelect}
                value={inquiryFilter}
                onChange={(e) => setInquiryFilter(e.target.value)}
              >
                <option value="all">All Inquiries</option>
                <option value="new">New</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>

            {inquiries.length === 0 ? (
              <div className={styles.emptyState}>
                <div className={styles.emptyIcon}>✉️</div>
                <h3>No customer inquiries yet</h3>
                <p>Submissions from /contact appear here automatically.</p>
              </div>
            ) : (
              <div className={styles.tableWrapper}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Subject</th>
                      <th>Message Preview</th>
                      <th>Status</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inquiries.map((inq) => (
                      <tr
                        key={inq._id}
                        className={selectedInquiry?._id === inq._id ? styles.rowSelected : styles.rowClickable}
                        onClick={() => {
                          setSelectedInquiry(inq);
                          setInquiryNotes(inq.adminNotes || "");
                        }}
                      >
                        <td>
                          <div className={styles.custName}>{inq.name}</div>
                          <div style={{ fontSize: "0.75rem", color: "#6C7A6C" }}>{inq.email}</div>
                        </td>
                        <td><strong>{inq.subject}</strong></td>
                        <td style={{ maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {inq.message}
                        </td>
                        <td><StatusBadge status={inq.status} /></td>
                        <td style={{ fontSize: "0.75rem", color: "#6C7A6C" }}>
                          {new Date(inq.createdAt).toLocaleDateString("en-IN")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {/* TAB 3: Newsletter Subscribers */}
        {activeTab === "newsletter" && (
          <>
            <div className={styles.filterRow}>
              <input
                type="search"
                className={styles.searchInput}
                placeholder="Search subscriber email…"
                value={subSearch}
                onChange={(e) => setSubSearch(e.target.value)}
              />
            </div>

            {subscribers.length === 0 ? (
              <div className={styles.emptyState}>
                <div className={styles.emptyIcon}>📬</div>
                <h3>No newsletter subscribers yet</h3>
                <p>Customers who subscribe via the homepage newsletter signup appear here.</p>
              </div>
            ) : (
              <div className={styles.tableWrapper}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Email Address</th>
                      <th>Source</th>
                      <th>Status</th>
                      <th>Subscribed Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subscribers.map((s) => (
                      <tr key={s._id}>
                        <td><strong>{s.email}</strong></td>
                        <td>{s.source}</td>
                        <td><StatusBadge status={s.status} /></td>
                        <td style={{ fontSize: "0.75rem", color: "#6C7A6C" }}>
                          {new Date(s.createdAt).toLocaleString("en-IN")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>

      {/* Inquiry Drawer */}
      {selectedInquiry && activeTab === "inquiries" && (
        <aside className={styles.drawer} aria-label="Customer Inquiry Detail">
          <div className={styles.drawerHeader}>
            <h3>Inquiry Details</h3>
            <button type="button" className={styles.drawerClose} onClick={() => setSelectedInquiry(null)}>✕</button>
          </div>
          <div className={styles.drawerBody}>
            <div className={styles.drawerSection}>
              <h4>Sender</h4>
              <p><strong>Name:</strong> {selectedInquiry.name}</p>
              <p><strong>Email:</strong> {selectedInquiry.email}</p>
              <p><strong>Subject:</strong> {selectedInquiry.subject}</p>
              <p><strong>Status:</strong> <StatusBadge status={selectedInquiry.status} /></p>
            </div>
            <div className={styles.drawerSection}>
              <h4>Message</h4>
              <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.55 }}>{selectedInquiry.message}</p>
            </div>
            <div className={styles.drawerSection}>
              <h4>Admin Notes &amp; Status</h4>
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Internal Resolution Notes</label>
                <textarea
                  rows={3}
                  className={styles.formInput}
                  value={inquiryNotes}
                  onChange={(e) => setInquiryNotes(e.target.value)}
                />
              </div>
              <div className={styles.actionGroup} style={{ marginTop: "0.75rem" }}>
                <button type="button" className={styles.btnSecondary} disabled={saving} onClick={() => handleUpdateInquiry("in_progress")}>
                  Mark In Progress
                </button>
                <button type="button" className={styles.btnPrimary} disabled={saving} onClick={() => handleUpdateInquiry("resolved")}>
                  Mark Resolved
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
