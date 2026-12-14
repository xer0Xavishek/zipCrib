import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  Spinner,
  Textarea,
  useToast,
} from './index';
import {
  createBookingIncidentApi,
  getBookingIncidentsApi,
  getBookingMessagesApi,
  postBookingMessageApi,
} from '../api/disputes';
import { useAuth } from '../context/AuthContext';

const SEVERITY_BADGE = {
  low: 'neutral',
  medium: 'highlight',
  high: 'error',
  critical: 'error',
};

const INCIDENT_STATUS_BADGE = {
  open: 'highlight',
  under_review: 'sage',
  resolved: 'primary',
  dismissed: 'neutral',
};

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

/**
 * BookingChatTab — Feature 3.8 (Avishek Biswas).
 * Persisted booking conversation (auto-polled every 4s) and Incident Reporting
 * with Cloudinary evidence + Gemini AI bilingual summary, severity & suggested steps.
 */
export default function BookingChatTab({ booking }) {
  const { user } = useAuth();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState([]);
  const [incidents, setIncidents] = useState([]);

  const [msgText, setMsgText] = useState('');
  const [msgAttachment, setMsgAttachment] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  const [incForm, setIncForm] = useState({
    title: '',
    category: 'damage',
    preferredLanguage: 'en',
    description: '',
    photos: [],
  });
  const [submittingInc, setSubmittingInc] = useState(false);

  const bottomRef = useRef(null);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    try {
      const [mRes, iRes] = await Promise.all([
        getBookingMessagesApi(booking._id),
        getBookingIncidentsApi(booking._id),
      ]);
      setMessages(mRes.data?.messages || []);
      setIncidents(iRes.data?.incidents || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not load chat & incidents');
    } finally {
      setLoading(false);
    }
  }, [booking._id, toast]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  // 4-second live polling for new messages
  useEffect(() => {
    const timer = setInterval(async () => {
      try {
        const res = await getBookingMessagesApi(booking._id);
        if (res.data?.messages) {
          setMessages(res.data.messages);
        }
      } catch {
        // silent background poll failure
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [booking._id]);

  const handleChatPhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await readFileAsDataUrl(file);
      setMsgAttachment(url);
    } catch {
      toast.error('Could not read attached photo');
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!msgText.trim() && !msgAttachment) return;
    setSendingMsg(true);
    try {
      const res = await postBookingMessageApi(booking._id, {
        text: msgText.trim(),
        attachments: msgAttachment ? [msgAttachment] : [],
      });
      setMessages((prev) => [...prev, res.data.message]);
      setMsgText('');
      setMsgAttachment('');
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not send message');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleIncidentPhotos = async (e) => {
    const files = Array.from(e.target.files || []).slice(0, 4);
    if (files.length === 0) return;
    try {
      const urls = await Promise.all(files.map(readFileAsDataUrl));
      setIncForm((p) => ({ ...p, photos: [...p.photos, ...urls].slice(0, 5) }));
    } catch {
      toast.error('Could not load evidence images');
    }
  };

  const handleCreateIncident = async (e) => {
    e.preventDefault();
    setSubmittingInc(true);
    try {
      const res = await createBookingIncidentApi(booking._id, incForm);
      setIncidents((prev) => [res.data.incident, ...prev]);
      setIncForm({
        title: '',
        category: 'damage',
        preferredLanguage: 'en',
        description: '',
        photos: [],
      });
      toast.success(res.message || 'Incident submitted and triaged by Gemini AI');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to file incident');
    } finally {
      setSubmittingInc(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="md" />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
      {/* Persisted Booking Chat */}
      <Card className="flex flex-col h-[520px] lg:sticky lg:top-4">
        <div className="flex items-center justify-between border-b border-surface-alt pb-3 mb-3">
          <div>
            <h2 className="font-display text-xl text-heading">Booking Chat</h2>
            <p className="text-xs text-body">Direct Owner–Brand thread · Syncs every 4s</p>
          </div>
          <Badge variant="sage">{messages.length} messages</Badge>
        </div>

        <div className="flex-1 overflow-y-auto space-y-3 pr-1">
          {messages.length === 0 ? (
            <EmptyState
              title="No messages yet"
              description="Coordinate drop-off gates, shelf labels, or pickup timing directly with your counterparty."
            />
          ) : (
            messages.map((m) => {
              const mine = m.sender?._id === user?._id || m.sender === user?._id;
              return (
                <div key={m._id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[82%] rounded-xl px-3.5 py-2.5 text-sm ${
                      mine
                        ? 'bg-primary text-white'
                        : 'bg-bg border border-surface-alt text-heading'
                    }`}
                  >
                    <p className={`text-[10px] mb-1 ${mine ? 'text-white/80' : 'text-body'}`}>
                      {m.sender?.name || 'User'} ({m.sender?.role || 'member'}) ·{' '}
                      {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                    {m.text && <p className="whitespace-pre-wrap">{m.text}</p>}
                    {(m.attachments || []).map((att, i) => (
                      <a key={i} href={att.url} target="_blank" rel="noreferrer">
                        <img
                          src={att.url}
                          alt="Chat attachment"
                          className="mt-2 max-h-40 rounded-lg object-cover border border-white/20"
                        />
                      </a>
                    ))}
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={handleSendMessage} className="mt-3 border-t border-surface-alt pt-3 space-y-2">
          {msgAttachment && (
            <div className="flex items-center gap-2 text-xs text-body">
              <img src={msgAttachment} alt="Preview" className="h-10 w-10 rounded object-cover" />
              <span>Image ready to attach</span>
              <button
                type="button"
                className="text-error underline"
                onClick={() => setMsgAttachment('')}
              >
                Remove
              </button>
            </div>
          )}
          <div className="flex items-center gap-2">
            <label className="cursor-pointer rounded-md border border-surface-alt px-2.5 py-2 text-xs text-heading hover:bg-bg">
              Photo
              <input type="file" accept="image/*" className="hidden" onChange={handleChatPhoto} />
            </label>
            <input
              type="text"
              value={msgText}
              onChange={(e) => setMsgText(e.target.value)}
              placeholder="Write a message..."
              className="flex-1 rounded-md border border-surface-alt bg-white px-3 py-2 text-sm text-heading focus:border-primary focus:outline-none"
            />
            <Button type="submit" size="sm" loading={sendingMsg}>
              Send
            </Button>
          </div>
        </form>
      </Card>

      {/* Incident Report & AI Dispute Triage */}
      <div className="space-y-5">
        <Card>
          <h2 className="font-display text-xl text-heading mb-1">Raise Incident / Dispute</h2>
          <p className="text-xs text-body mb-4">
            Submit evidence if goods are damaged, missing, or access is blocked. Gemini AI summarizes the issue and assigns severity for Admin resolution.
          </p>
          <form onSubmit={handleCreateIncident} className="space-y-3">
            <Input
              label="Incident Title"
              required
              minLength={4}
              placeholder="e.g. Water leakage near Rack B damaged 3 cartons"
              value={incForm.title}
              onChange={(e) => setIncForm((p) => ({ ...p, title: e.target.value }))}
            />
            <div className="grid grid-cols-2 gap-3">
              <Select
                label="Category"
                value={incForm.category}
                onChange={(e) => setIncForm((p) => ({ ...p, category: e.target.value }))}
                options={[
                  { value: 'damage', label: 'Goods / Property Damage' },
                  { value: 'missing_inventory', label: 'Missing Inventory' },
                  { value: 'access_denied', label: 'Facility Access Issue' },
                  { value: 'payment_dispute', label: 'Payment / Deposit Dispute' },
                  { value: 'other', label: 'Other Issue' },
                ]}
              />
              <Select
                label="AI Summary Language"
                value={incForm.preferredLanguage}
                onChange={(e) => setIncForm((p) => ({ ...p, preferredLanguage: e.target.value }))}
                options={[
                  { value: 'en', label: 'English (+ Bangla backup)' },
                  { value: 'bn', label: 'বাংলা (+ English backup)' },
                ]}
              />
            </div>
            <Textarea
              label="Detailed Description"
              required
              minLength={10}
              rows={3}
              placeholder="Describe what happened, affected SKU quantities, and timestamps..."
              value={incForm.description}
              onChange={(e) => setIncForm((p) => ({ ...p, description: e.target.value }))}
            />
            <div className="space-y-1">
              <label className="block text-xs font-medium text-heading">
                Evidence Photos (up to 5)
              </label>
              <input type="file" accept="image/*" multiple onChange={handleIncidentPhotos} className="text-xs" />
              {incForm.photos.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {incForm.photos.map((src, idx) => (
                    <img key={idx} src={src} alt="Evidence" className="h-12 w-12 rounded object-cover border" />
                  ))}
                </div>
              )}
            </div>
            <Button type="submit" loading={submittingInc}>
              Submit &amp; Run AI Dispute Triage
            </Button>
          </form>
        </Card>

        {/* Incidents List */}
        {incidents.length > 0 && (
          <Card className="space-y-4">
            <h3 className="font-display text-lg text-heading">Booking Incidents ({incidents.length})</h3>
            <div className="space-y-3">
              {incidents.map((inc) => (
                <div key={inc._id} className="rounded-xl border border-surface-alt bg-bg/50 p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-heading">{inc.title}</span>
                    <div className="flex items-center gap-1.5">
                      <Badge variant={SEVERITY_BADGE[inc.aiTriage?.severity] || 'neutral'}>
                        Severity: {inc.aiTriage?.severity || 'medium'}
                      </Badge>
                      <Badge variant={INCIDENT_STATUS_BADGE[inc.status] || 'neutral'}>
                        {inc.status.replace('_', ' ')}
                      </Badge>
                    </div>
                  </div>
                  <p className="text-xs text-body">{inc.description}</p>
                  {(inc.aiTriage?.summaryEn || inc.aiTriage?.summaryBn) && (
                    <div className="rounded-lg bg-white border border-surface-alt p-3 text-xs space-y-1">
                      <p className="font-semibold text-primary">AI Dispute Triage Summary</p>
                      {inc.aiTriage.summaryEn && <p className="text-heading">{inc.aiTriage.summaryEn}</p>}
                      {inc.aiTriage.summaryBn && (
                        <p className="font-bangla text-body">{inc.aiTriage.summaryBn}</p>
                      )}
                      {inc.aiTriage.suggestedSteps?.length > 0 && (
                        <ul className="list-disc pl-4 text-body pt-1">
                          {inc.aiTriage.suggestedSteps.map((st, idx) => (
                            <li key={idx}>{st}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                  {inc.photos?.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {inc.photos.map((ph, idx) => (
                        <a key={idx} href={ph.url} target="_blank" rel="noreferrer">
                          <img src={ph.url} alt="Incident proof" className="h-14 w-14 rounded object-cover border" />
                        </a>
                      ))}
                    </div>
                  )}
                  {inc.resolutionNote && (
                    <p className="text-xs text-primary font-medium">
                      Admin Resolution Note: {inc.resolutionNote}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
