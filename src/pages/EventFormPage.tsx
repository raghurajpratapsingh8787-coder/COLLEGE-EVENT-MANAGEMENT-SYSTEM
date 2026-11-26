import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Upload, ArrowLeft } from 'lucide-react';
import { apiFetch, ApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { EventImage } from '../components/EventImage';
import { PageTransition } from '../animations/motion';
import type { CampusEvent, EventCategory } from '../types';

const PRESET_BANNERS = [
  { label: 'Innovation Hackathon', url: '/src/assets/images/event_tech_hackathon_1795599897455.jpg' },
  { label: 'Performing Arts Gala', url: '/src/assets/images/event_cultural_gala_1795599897418.jpg' },
  { label: 'Robotics & Maker Lab', url: '/src/assets/images/event_workshop_robotics_1795599897486.jpg' },
  { label: 'Athletics Stadium', url: '/src/assets/images/event_sports_championship_1795599898427.jpg' },
];

const eventFormSchema = z
  .object({
    eventCode: z.string().trim().min(3, 'Event ID required').max(30),
    title: z.string().trim().min(3, 'Title is required').max(160),
    description: z.string().trim().min(10, 'Provide a description (min 10 chars)').max(4000),
    bannerUrl: z.string().trim().optional().default(''),
    categoryId: z.string().min(1, 'Select a category'),
    organizerName: z.string().trim().min(2, 'Organizer name required'),
    department: z.string().trim().min(2, 'Department required'),
    venue: z.string().trim().min(2, 'Venue required'),
    eventDate: z.string().min(4, 'Event date required'),
    startTime: z.string().min(3, 'Start time required'),
    endTime: z.string().min(3, 'End time required'),
    registrationDeadline: z.string().min(4, 'Deadline required'),
    maxParticipants: z.coerce.number().int().min(1).max(10000),
    registrationFee: z.coerce.number().min(0).max(100000),
    eventType: z.enum([
      'Technical',
      'Cultural',
      'Sports',
      'Academic',
      'Workshop',
      'Seminar',
      'Competition',
      'Fest',
      'Other',
    ]),
    status: z.enum([
      'draft',
      'pending_approval',
      'approved',
      'published',
      'registration_open',
      'registration_closed',
      'completed',
      'cancelled',
    ]),
    rules: z.string().trim().max(2000).optional(),
    contactInfo: z.string().trim().min(3, 'Contact info required'),
    featured: z.boolean().optional(),
  })
  .refine((d) => new Date(d.registrationDeadline) <= new Date(d.eventDate), {
    message: 'Registration deadline must be on or before the event date',
    path: ['registrationDeadline'],
  });

type EventFormValues = z.infer<typeof eventFormSchema>;

export function EventFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [uploading, setUploading] = useState(false);

  const { data: catData } = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<{ categories: EventCategory[] }>('/api/categories'),
  });

  const { data: existingData } = useQuery({
    queryKey: ['events', 'detail', id],
    queryFn: () => apiFetch<{ event: CampusEvent }>(`/api/events/${id}`),
    enabled: isEdit,
  });

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema) as never,
    defaultValues: {
      eventCode: `QDR-${Math.floor(1000 + Math.random() * 9000)}`,
      bannerUrl: PRESET_BANNERS[0].url,
      organizerName: user?.organizer?.organizationName || user?.name || '',
      department: user?.department || 'Computer Science',
      startTime: '10:00',
      endTime: '16:00',
      maxParticipants: 100,
      registrationFee: 0,
      eventType: 'Technical',
      status: user?.role === 'super_admin' ? 'registration_open' : 'pending_approval',
      rules: 'Carry a valid college ID card and your Quadra digital QR pass.',
      contactInfo: user?.email || '',
      featured: false,
    },
  });

  useEffect(() => {
    if (existingData?.event) {
      const ev = existingData.event;
      reset({
        eventCode: ev.eventCode,
        title: ev.title,
        description: ev.description,
        bannerUrl: ev.bannerUrl,
        categoryId: typeof ev.categoryId === 'object' ? ev.categoryId._id : ev.categoryId,
        organizerName: ev.organizerName,
        department: ev.department,
        venue: ev.venue,
        eventDate: ev.eventDate.slice(0, 10),
        startTime: ev.startTime,
        endTime: ev.endTime,
        registrationDeadline: ev.registrationDeadline.slice(0, 10),
        maxParticipants: ev.maxParticipants,
        registrationFee: ev.registrationFee,
        eventType: ev.eventType,
        status: ev.status,
        rules: ev.rules,
        contactInfo: ev.contactInfo,
        featured: ev.featured,
      });
    } else if (catData?.categories?.[0]) {
      setValue('categoryId', catData.categories[0]._id);
    }
  }, [existingData, catData, reset, setValue]);

  const bannerUrl = watch('bannerUrl');

  const handleBannerUpload = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('banner', file);
      const res = await apiFetch<{ url: string }>('/api/events/upload-banner', {
        method: 'POST',
        body: fd,
      });
      setValue('bannerUrl', res.url);
      showToast('Banner uploaded and verified', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Banner upload failed', 'error');
    } finally {
      setUploading(false);
    }
  };

  const mutation = useMutation({
    mutationFn: (values: EventFormValues) =>
      apiFetch<{ event: CampusEvent }>(isEdit ? `/api/events/${id}` : '/api/events', {
        method: isEdit ? 'PUT' : 'POST',
        body: JSON.stringify(values),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['events'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['approvals'] });
      showToast(isEdit ? 'Event updated' : 'Event saved', 'success');
      navigate(`/events/${res.event._id}`);
    },
    onError: (err) => {
      showToast(err instanceof ApiError ? err.message : 'Save failed', 'error');
    },
  });

  return (
    <PageTransition>
      <div className="max-w-4xl mx-auto space-y-6">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>

        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {isEdit ? 'Edit Event' : 'Create New Event'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Configure schedule, registration deadlines, capacity, and admission rules.
          </p>
        </div>

        <form
          onSubmit={handleSubmit((v) => mutation.mutate(v))}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6"
        >
          {/* Banner Preview & Upload */}
          <div className="space-y-3">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Event Banner
            </label>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-5 h-36 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700">
                <EventImage src={bannerUrl} alt="Event banner preview" className="w-full h-full" />
              </div>
              <div className="md:col-span-7 space-y-3">
                <div className="flex flex-wrap gap-2">
                  {PRESET_BANNERS.map((p) => (
                    <button
                      key={p.url}
                      type="button"
                      onClick={() => setValue('bannerUrl', p.url)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                        bannerUrl === p.url
                          ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                  <Upload className="h-3.5 w-3.5" />
                  {uploading ? 'Uploading...' : 'Upload Custom Banner (JPG/PNG/WebP)'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleBannerUpload(f);
                    }}
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Event ID</label>
              <input
                {...register('eventCode')}
                readOnly={isEdit}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              {errors.eventCode && <p className="text-xs text-rose-500 mt-1">{errors.eventCode.message}</p>}
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Event Title</label>
              <input
                {...register('title')}
                placeholder="Annual Robotics & AI Summit"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              {errors.title && <p className="text-xs text-rose-500 mt-1">{errors.title.message}</p>}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Event Description</label>
            <textarea
              rows={4}
              {...register('description')}
              placeholder="Describe the schedule, keynote speakers, prerequisites, and outcomes..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            {errors.description && (
              <p className="text-xs text-rose-500 mt-1">{errors.description.message}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Category</label>
              <select
                {...register('categoryId')}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {(catData?.categories || []).map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {errors.categoryId && (
                <p className="text-xs text-rose-500 mt-1">{errors.categoryId.message}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Event Type</label>
              <select
                {...register('eventType')}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {[
                  'Technical',
                  'Cultural',
                  'Sports',
                  'Academic',
                  'Workshop',
                  'Seminar',
                  'Competition',
                  'Fest',
                  'Other',
                ].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Workflow Status</label>
              <select
                {...register('status')}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="draft">Draft</option>
                <option value="pending_approval">Submit for Approval</option>
                {user?.role === 'super_admin' && (
                  <>
                    <option value="approved">Approved</option>
                    <option value="published">Published</option>
                    <option value="registration_open">Registration Open</option>
                    <option value="registration_closed">Registration Closed</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </>
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Organizer Name</label>
              <input
                {...register('organizerName')}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Department</label>
              <input
                {...register('department')}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Venue</label>
              <input
                {...register('venue')}
                placeholder="Founders Auditorium"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              {errors.venue && <p className="text-xs text-rose-500 mt-1">{errors.venue.message}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Event Date</label>
              <input
                type="date"
                {...register('eventDate')}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              {errors.eventDate && <p className="text-xs text-rose-500 mt-1">{errors.eventDate.message}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Start Time</label>
              <input
                type="time"
                {...register('startTime')}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">End Time</label>
              <input
                type="time"
                {...register('endTime')}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Registration Deadline</label>
              <input
                type="date"
                {...register('registrationDeadline')}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              {errors.registrationDeadline && (
                <p className="text-xs text-rose-500 mt-1">{errors.registrationDeadline.message}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Maximum Participants</label>
              <input
                type="number"
                min={1}
                {...register('maxParticipants')}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Registration Fee ($)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                {...register('registrationFee')}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Contact Information</label>
              <input
                {...register('contactInfo')}
                placeholder="events@quadra.edu · Ext 402"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              {errors.contactInfo && (
                <p className="text-xs text-rose-500 mt-1">{errors.contactInfo.message}</p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Event Rules & Requirements</label>
            <textarea
              rows={2}
              {...register('rules')}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>

          {user?.role === 'super_admin' && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" {...register('featured')} className="rounded" />
              Feature this event on the Discovery hero spotlight
            </label>
          )}

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => navigate('/events')}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-medium"
            >
              {mutation.isPending ? 'Saving...' : isEdit ? 'Update Event' : 'Save Event'}
            </button>
          </div>
        </form>
      </div>
    </PageTransition>
  );
}
