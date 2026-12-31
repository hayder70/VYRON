/** The Marketplace window: discover, preview, install and manage, all on this computer. */
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { ArrowLeft, Star, X } from 'lucide-react';
import { WALLPAPERS, type VyronTheme } from '../types/vyron';
import { setPanelLook, usePanelLook } from '../utils/panelLook';
import { PERMISSIONS } from '../studio/format';
import { allPermissions, component, useComponents } from '../studio/library';
import { Preview } from '../studio/Preview';
import { MAX_PACKAGE, PACKAGE_ID, RELEASE, download, pack, withParts, type Package, type Reading } from '../studio/packageFile';
import { cleanLook, useThemes, type ThemeLook } from '../studio/themeStore';
import { button, card, chip, heading, hint, input, type StudioProps } from '../studio/ui';
import { change, useWidgets } from '../widgets/store';
import { KINDS as WIDGETS } from '../widgets/views';
import { CATALOG, CATEGORIES, type Category, type Listing } from './catalog';
import { compare, install, installed, notes, officialFile, openPackage, requirements, restore, setActive, setNote, uninstall, useInstalled, type Installed, type Result } from './manager';
import { signer } from './sign';

interface Entry {
  id: string;
  pkg: Package;
  listing?: Listing;
  record?: Installed;
}

type Props = StudioProps & { onClose: () => void; theme: VyronTheme; onUpdateTheme: (patch: Partial<VyronTheme>) => void; lang: 'en' | 'ar' };

const VIEWS = [['discover', 'Discover', 'اكتشف'], ['installed', 'Installed', 'المثبّت'], ['publish', 'Publish', 'انشر']] as const;
const SORTS = [['featured', 'Featured', 'مختارات'], ['new', 'New', 'الجديد'], ['updated', 'Recently updated', 'حُدّث مؤخراً'], ['name', 'By name', 'بالاسم']] as const;

function ThemeSample({ look, current }: { look: ThemeLook; current: VyronTheme }) {
  const all = { ...current, ...look };
  const picture = WALLPAPERS.find((w) => w.id === all.wallpaperId) as { url?: string } | undefined;
  const ground: CSSProperties = all.bgMode === 'gradient' ? { background: `linear-gradient(150deg, ${all.bgColor}, ${all.bgColor2})` } : all.bgMode === 'solid' ? { background: all.bgColor } : { backgroundImage: `url("${picture?.url ?? ''}")`, backgroundSize: 'cover', backgroundColor: all.bgColor };
  const round = all.iconShape === 'circle' ? '50%' : all.iconShape === 'square' ? '26%' : undefined;
  const clip = all.iconShape === 'hexagon' ? 'polygon(25% 5%,75% 5%,100% 50%,75% 95%,25% 95%,0 50%)' : undefined;
  const side = all.dockPosition === 'left' || all.dockPosition === 'right';
  return (
    <div data-sample dir="ltr" className="relative aspect-video w-full overflow-hidden rounded-2xl" style={ground}>
      <div className="absolute top-[14%] right-[10%] h-[40%] w-[36%] rounded-xl border border-white/20" style={{ background: all.appearance === 'light' ? 'rgba(241,245,249,0.85)' : 'rgba(16,18,28,0.7)' }}>
        <div className="m-3 h-1.5 w-1/2 rounded-full" style={{ background: all.accent }} />
      </div>
      <div className={`absolute flex gap-1.5 ${side ? 'top-1/2 left-2 -translate-y-1/2 flex-col' : 'bottom-2 left-1/2 -translate-x-1/2 items-end'}`}>
        {[0, 1, 2, 3, 4].map((i) => <span key={i} className="grid h-5 w-5 place-items-center" style={{ background: all.iconBgColor, borderRadius: round, clipPath: clip, marginBottom: all.dockArrangement === 'arch' && !side ? [0, 6, 9, 6, 0][i] : 0 }}><span className="h-1.5 w-1.5 rounded-full" style={{ background: all.iconGlyphColor }} /></span>)}
      </div>
    </div>
  );
}

export function Market({ onClose, theme, onUpdateTheme, lang, ...props }: Props) {
  const { t, onNotify } = props;
  const records = useInstalled();
  const all = useComponents();
  const panel = usePanelLook();
  const { widgets } = useWidgets();
  const [view, setView] = useState<(typeof VIEWS)[number][0]>('discover');
  const [category, setCategory] = useState<Category | ''>('');
  const [sort, setSort] = useState<(typeof SORTS)[number][0]>('featured');
  const [query, setQuery] = useState('');
  const [only, setOnly] = useState<'' | 'installed' | 'updates'>('');
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fromFile, setFromFile] = useState<{ file: string; reading: Reading } | null>(null);
  const [asking, setAsking] = useState(false);
  const [undoLook, setUndoLook] = useState<{ theme: ThemeLook; panel: typeof panel } | null>(null);
  const [fileInfo, setFileInfo] = useState<Record<string, Package>>({});

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !(e.target as HTMLElement).closest('input, textarea, select')) onClose();
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [onClose]);

  // Packages that came from files are read again, under the same checks, before anything is shown.
  useEffect(() => {
    let gone = false;
    void Promise.all(records.filter((r) => r.source === 'file').map(async (r) => [r.id, (await openPackage(r.file)).pkg] as const)).then((list) => {
      if (!gone) setFileInfo(Object.fromEntries(list.filter((x): x is readonly [string, Package] => !!x[1])));
    });
    return () => { gone = true; };
  }, [records]);

  const entries: Entry[] = useMemo(() => {
    const official: Entry[] = CATALOG.map((l) => ({ id: l.pkg.id, pkg: l.pkg, listing: l, record: records.find((r) => r.id === l.pkg.id) }));
    const others: Entry[] = records.flatMap((r) => (r.source === 'file' && fileInfo[r.id] ? [{ id: r.id, pkg: fileInfo[r.id], record: r }] : []));
    return [...official, ...others];
  }, [records, fileInfo]);

  const hasUpdate = (e: Entry) => !!e.listing && !!e.record && compare(e.listing.pkg.version_name, e.record.version) > 0;
  const name = (e: Entry) => (lang === 'ar' && e.listing ? e.listing.ar : e.pkg.name);
  const about = (e: Entry) => (lang === 'ar' && e.listing ? e.listing.descriptionAr : (e.pkg.description ?? ''));
  const categoryName = (id?: string) => {
    const found = CATEGORIES.find((c) => c[0] === id);
    return found ? t(found[1], found[2]) : t('Other', 'أخرى');
  };

  const needle = query.trim().toLowerCase();
  const shown = entries
    .filter((e) => (view === 'installed' ? !!e.record : true))
    .filter((e) => !category || e.pkg.category === category)
    .filter((e) => (only === 'installed' ? !!e.record : only === 'updates' ? hasUpdate(e) : true))
    .filter((e) => !needle || [e.pkg.name, e.listing?.ar, e.pkg.description, e.listing?.descriptionAr, e.pkg.author, e.id].some((s) => s?.toLowerCase().includes(needle)))
    .sort((a, b) =>
      sort === 'name' ? name(a).localeCompare(name(b))
        : sort === 'new' ? (b.listing?.added ?? '').localeCompare(a.listing?.added ?? '')
        : sort === 'updated' ? (b.listing?.updated ?? '').localeCompare(a.listing?.updated ?? '')
        : Number(!!b.listing?.featured) - Number(!!a.listing?.featured));

  const entry = entries.find((e) => e.id === open);

  const run = async (work: () => Promise<Result> | Result, done: string) => {
    setBusy(true);
    try {
      const result = await work();
      onNotify(result.ok ? done : result.problem!);
    } finally {
      setBusy(false);
    }
  };

  const use = (pkg: Package) => {
    if (pkg.theme) {
      setUndoLook({ theme: cleanLook({ appearance: 'dark', uiFont: 'default', ...theme }), panel });
      const look = pkg.theme.theme;
      const newGround = look.bgMode !== undefined || look.wallpaperId !== undefined;
      onUpdateTheme({ ...look, ...(newGround && { customWallpaperUrl: undefined }) });
      if (Object.keys(pkg.theme.panel).length) setPanelLook(pkg.theme.panel);
    }
    if (pkg.layout) change(() => pkg.layout!);
    onNotify(pkg.layout ? t('Placed on the desktop. Undo is in Widgets.', 'وُضع على سطح المكتب. التراجع من «الأدوات».') : t('Theme applied', 'تم تطبيق الثيم'));
  };

  const sample = (pkg: Package, simulate: boolean) => {
    const find = (id: string) => pkg.components.find((d) => d.id === id) ?? component(id)?.def;
    return (
      <div className="flex min-w-0 flex-col gap-2">
        {pkg.screenshots?.map((src, i) => <img key={i} src={src} alt="" className="w-full rounded-2xl" />)}
        {pkg.theme && <ThemeSample look={pkg.theme.theme} current={theme} />}
        {pkg.layout && (
          <div data-sample dir="ltr" className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black/40">
            {pkg.layout.map((w) => <span key={w.id} className="absolute grid place-items-center overflow-hidden rounded-md border border-white/30 bg-white/10 text-center text-[9px]" style={{ left: `${(w.x / 1280) * 100}%`, top: `${(w.y / 720) * 100}%`, width: `${(w.w / 1280) * 100}%`, height: `${(w.h / 720) * 100}%` }}>{(w.data.def && find(w.data.def)?.name) || t(WIDGETS[w.type].en, WIDGETS[w.type].ar)}</span>)}
          </div>
        )}
        {/* A component that is not installed yet can be tried; parts inside parts show their names. */}
        {pkg.components.map((d) => <div key={d.id} className="flex flex-col gap-1"><span className={hint} data-no-translate>{d.name}</span><Preview key={`${d.id}-${simulate}`} def={d} simulate={simulate} {...props} /></div>)}
      </div>
    );
  };

  const details = (e: Entry) => {
    const { pkg, record } = e;
    const find = (id: string) => pkg.components.find((d) => d.id === id) ?? component(id)?.def;
    const permissions = [...new Set(pkg.components.flatMap((d) => allPermissions(d, find)))];
    const needs = pkg.requires ?? (record ? requirements(record) : []);
    const kept = notes();
    const note = Object.hasOwn(kept, e.id) ? kept[e.id] : { stars: 0, text: '' };
    return (
      <div data-product className="grid items-start gap-3 lg:grid-cols-2">
        <div className={card}>
          <button type="button" className={`${button} self-start`} onClick={() => { setOpen(null); setAsking(false); }}><ArrowLeft className="me-1 inline h-3 w-3 rtl:rotate-180" />{t('Back', 'رجوع')}</button>
          <h3 className="text-[16px] font-semibold"><bdi data-no-translate>{name(e)}</bdi></h3>
          <p className="text-[12px]" dir="auto" data-no-translate>{about(e)}</p>
          <p className={hint}>{categoryName(pkg.category)} · {t('Version', 'الإصدار')} <bdi data-no-translate>{pkg.version_name}</bdi> · {t('Author', 'المؤلف')}: <bdi data-no-translate>{pkg.author || '—'}</bdi> · {t('License', 'الرخصة')}: <bdi data-no-translate>{pkg.license || '—'}</bdi></p>
          <p className={hint}>
            {e.listing ? t('Official: ships inside VYRON.', 'رسمي: يأتي داخل VYRON.') : record?.signer ? <>{t('Signed by key', 'موقّع بالمفتاح')} <bdi data-no-translate>{record.signer}</bdi></> : t('From a file, not signed. The author is not verified.', 'من ملف وغير موقّع. المؤلف غير موثّق.')}
          </p>
          <p className={heading}>{t('It asks to', 'يطلب')}</p>
          {permissions.length ? permissions.map((p) => <span key={p} className="text-[11.5px]">• {t(...PERMISSIONS[p])}</span>) : <span className={hint}>{t('Nothing', 'لا شيء')}</span>}
          {needs.length > 0 && <p className="text-[11.5px]">{t('Needs', 'يحتاج')}: <bdi data-no-translate>{needs.map((n) => `${n.id} ${n.version}+`).join(', ')}</bdi></p>}

          <div className="flex flex-wrap gap-1.5 pt-1">
            {!record && <button type="button" disabled={busy} className={`${button} vyron-accent-soft vyron-accent-ring`} onClick={() => void run(async () => install(await officialFile(e.id), 'official'), t('Installed', 'تم التثبيت'))}>{t('Install', 'تثبيت')}</button>}
            {hasUpdate(e) && <button type="button" disabled={busy} className={`${button} vyron-accent-soft vyron-accent-ring`} onClick={() => void run(async () => install(await officialFile(e.id), 'official'), t('Updated', 'تم التحديث'))}>{t('Update', 'تحديث')}</button>}
            {record && (pkg.theme || pkg.layout) && <button type="button" disabled={!record.enabled} className={button} onClick={() => use(pkg)}>{pkg.layout ? t('Place on desktop', 'ضعه على سطح المكتب') : t('Apply', 'تطبيق')}</button>}
            {undoLook && pkg.theme && <button type="button" className={button} onClick={() => { onUpdateTheme(undoLook.theme); setPanelLook(undoLook.panel); setUndoLook(null); }}>{t('Undo apply', 'تراجع عن التطبيق')}</button>}
            {record && <button type="button" className={button} aria-pressed={record.enabled} onClick={() => setActive(e.id, !record.enabled)}>{record.enabled ? t('Turn off', 'إيقاف') : t('Turn on', 'تشغيل')}</button>}
            {record && record.previous.length > 0 && <button type="button" disabled={busy} className={button} onClick={() => void run(() => restore(e.id), t('Earlier version restored', 'أُعيد الإصدار السابق'))}>{t('Restore previous version', 'استعادة الإصدار السابق')}</button>}
            {record && !asking && <button type="button" className={button} onClick={() => setAsking(true)}>{t('Uninstall', 'إلغاء التثبيت')}</button>}
            {record && asking && (
              <>
                <button type="button" className={`${button} !text-rose-300`} onClick={() => { setAsking(false); void run(() => uninstall(e.id), t('Uninstalled', 'أُلغي التثبيت')); }}>{t('Yes, uninstall', 'نعم، ألغِ التثبيت')}</button>
                <button type="button" className={button} onClick={() => setAsking(false)}>{t('Cancel', 'إلغاء')}</button>
              </>
            )}
            {record && <button type="button" className={button} onClick={() => download(e.id, record.file)}>{t('Share file', 'مشاركة الملف')}</button>}
          </div>

          <form key={e.id} className="vyron-hairline flex flex-col gap-1.5 border-t pt-2" onSubmit={(x) => {
            x.preventDefault();
            const form = x.currentTarget.elements;
            setNote(e.id, { stars: Number((form.namedItem('stars') as HTMLSelectElement).value), text: (form.namedItem('text') as HTMLTextAreaElement).value });
            onNotify(t('Saved', 'تم الحفظ'));
          }}>
            <p className={heading}>{t('My note', 'ملاحظتي')}</p>
            <p className={hint}>{t('Kept on this computer. Public ratings need an online store, which does not exist yet.', 'تبقى على هذا الحاسوب. التقييمات العامة تحتاج متجراً على الإنترنت وهو غير موجود بعد.')}</p>
            <select name="stars" defaultValue={note.stars} aria-label={t('My stars', 'نجومي')} className={input}>
              {[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n} className="bg-neutral-900 text-white">{n ? '★'.repeat(n) : t('No stars', 'بلا نجوم')}</option>)}
            </select>
            <textarea name="text" defaultValue={note.text} maxLength={1000} dir="auto" aria-label={t('My review', 'رأيي')} className={`${input} !h-16 py-1.5`} />
            <button type="submit" className={`${button} self-start`}>{t('Save note', 'حفظ الملاحظة')}</button>
          </form>
        </div>
        {sample(pkg, !record)}
      </div>
    );
  };

  const fileBox = (
    <div className={card}>
      <h3 className={heading}>{t('Install from a file', 'تثبيت من ملف')}</h3>
      <input type="file" accept=".vyronpkg,application/json" aria-label={t('Choose a marketplace package', 'اختر حزمة المتجر')} className="text-[11.5px]" onChange={async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (file.size > MAX_PACKAGE) return onNotify('That file is too large to be a VYRON package.');
        const text = await file.text();
        setFromFile({ file: text, reading: await openPackage(text) });
      }} />
      {fromFile?.reading.problem && <p role="alert" className="text-[11.5px] text-rose-300">{fromFile.reading.problem}</p>}
      {fromFile?.reading.pkg && (() => {
        const { pkg, permissions, signer: key } = fromFile.reading;
        const old = installed().find((r) => r.id === pkg!.id);
        return (
          <div data-found className="flex flex-col gap-1.5 text-[11.5px]">
            <p className="font-semibold"><bdi data-no-translate>{pkg!.name} {pkg!.version_name}</bdi></p>
            <p>{t('Author', 'المؤلف')}: <bdi data-no-translate>{pkg!.author || '—'}</bdi> · {t('License', 'الرخصة')}: <bdi data-no-translate>{pkg!.license || '—'}</bdi></p>
            <p className={hint}>{key ? <>{t('Signed by key', 'موقّع بالمفتاح')} <bdi data-no-translate>{key}</bdi>. {t('A key is not a verified identity.', 'المفتاح ليس هوية موثّقة.')}</> : t('Not signed. The author is not verified.', 'غير موقّع. المؤلف غير موثّق.')}</p>
            {old && <p className="text-amber-300">{t('Installed now', 'المثبّت الآن')}: <bdi data-no-translate>{old.version}</bdi>{pkg!.version_name && compare(pkg!.version_name, old.version) < 0 ? ` · ${t('this file is older', 'هذا الملف أقدم')}` : ''}</p>}
            <p className={heading}>{t('It asks to', 'يطلب')}</p>
            {permissions.length ? permissions.map((p) => <span key={p}>• {t(...PERMISSIONS[p])}</span>) : <span>{t('Nothing', 'لا شيء')}</span>}
            <div className="flex gap-1.5">
              <button type="button" disabled={busy} className={`${button} vyron-accent-soft vyron-accent-ring`} onClick={() => void run(async () => {
                const result = await install(fromFile.file, 'file');
                if (result.ok) setFromFile(null);
                return result;
              }, t('Installed', 'تم التثبيت'))}>{t('Install', 'تثبيت')}</button>
              <button type="button" className={button} onClick={() => setFromFile(null)}>{t('Cancel', 'إلغاء')}</button>
            </div>
            <div className="max-w-lg">{sample(pkg!, true)}</div>
          </div>
        );
      })()}
    </div>
  );

  return (
    <section role="dialog" aria-label="VYRON Marketplace" dir={lang === 'ar' ? 'rtl' : 'ltr'} className="vyron-glass vyron-text-primary fixed inset-2 z-[60] flex flex-col gap-3 rounded-3xl p-4" style={{ '--vyron-solid': '0.97' } as CSSProperties}>
      <header className="flex flex-wrap items-center gap-1.5">
        <h2 className="me-3 text-[15px] font-semibold" data-no-translate>VYRON Marketplace</h2>
        <div role="tablist" className="flex gap-1.5">
          {VIEWS.map(([id, en, ar]) => <button key={id} type="button" role="tab" aria-selected={view === id} className={chip(view === id)} onClick={() => { setView(id); setOpen(null); }}>{t(en, ar)}</button>)}
        </div>
        <span className={hint}>{t('Works offline. No account.', 'يعمل بلا إنترنت وبلا حساب.')}</span>
        <button type="button" onClick={onClose} aria-label={t('Close Marketplace', 'إغلاق المتجر')} className={`${button} ms-auto grid w-8 place-items-center !px-0`}><X className="h-3.5 w-3.5" /></button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
        {view === 'publish' ? <Publish {...props} components={all} widgets={widgets} /> : entry ? details(entry) : (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              <input className={`${input} !w-56`} dir="auto" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Search', 'بحث')} aria-label={t('Search the Marketplace', 'ابحث في المتجر')} />
              <select className={`${input} !w-40`} value={sort} aria-label={t('Order', 'الترتيب')} onChange={(e) => setSort(e.target.value as typeof sort)}>
                {SORTS.map(([id, en, ar]) => <option key={id} value={id} className="bg-neutral-900 text-white">{t(en, ar)}</option>)}
              </select>
              {view === 'discover' && ([['installed', 'Installed', 'المثبّت'], ['updates', 'Updates', 'التحديثات']] as const).map(([id, en, ar]) => <button key={id} type="button" aria-pressed={only === id} className={chip(only === id)} onClick={() => setOnly(only === id ? '' : id)}>{t(en, ar)}</button>)}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className={chip(!category)} onClick={() => setCategory('')}>{t('All', 'الكل')}</button>
              {CATEGORIES.map(([id, en, ar]) => <button key={id} type="button" className={chip(category === id)} onClick={() => setCategory(id)}>{t(en, ar)}</button>)}
            </div>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-2.5">
              {shown.map((e) => (
                <button key={e.id} type="button" data-item={e.id} onClick={() => { setOpen(e.id); setAsking(false); }} className={`${card} cursor-pointer text-start`}>
                  <span className="flex items-center gap-1 text-[13px] font-semibold"><bdi data-no-translate>{name(e)}</bdi>{e.listing?.featured && <Star className="h-3 w-3 shrink-0" style={{ color: props.accent }} />}</span>
                  <span className={`${hint} line-clamp-2 min-h-8`} data-no-translate dir="auto">{about(e)}</span>
                  <span className={hint}>{categoryName(e.pkg.category)} · <bdi data-no-translate>{e.pkg.version_name}</bdi></span>
                  {e.record && <span className="text-[11px]" style={{ color: props.accent }}>{hasUpdate(e) ? t('Update available', 'يوجد تحديث') : e.record.enabled ? t('Installed', 'مثبّت') : t('Turned off', 'موقوف')}</span>}
                </button>
              ))}
              {!shown.length && <p className={hint}>{t('Nothing matches.', 'لا توجد نتائج.')}</p>}
            </div>
            {fileBox}
          </>
        )}
      </div>
    </section>
  );
}

/** Makes a signed package file a creator can hand to anyone. There is no server to upload it to yet. */
function Publish({ t, onNotify, components: all, widgets }: StudioProps & { components: ReturnType<typeof useComponents>; widgets: ReturnType<typeof useWidgets>['widgets'] }) {
  const themes = useThemes();
  const [shot, setShot] = useState('');
  const [what, setWhat] = useState('');

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget.elements;
    const value = (key: string) => (form.namedItem(key) as HTMLInputElement).value.trim();
    const id = value('id');
    const version = value('version');
    if (!PACKAGE_ID.test(id) || id.startsWith('vy-')) return onNotify(t('The id is small letters, numbers and dashes, and does not begin with vy-.', 'المعرّف حروف صغيرة وأرقام وشرطات، ولا يبدأ بـ vy-.'));
    if (!RELEASE.test(version)) return onNotify(t('Write the version like 1.0.0.', 'اكتب الإصدار مثل 1.0.0.'));
    if (!value('name') || !value('author') || !value('license') || !what) return onNotify(t('Name, author, license and content are all needed.', 'الاسم والمؤلف والرخصة والمحتوى كلها مطلوبة.'));
    const [kind, key] = [what.slice(0, what.indexOf(':')), what.slice(what.indexOf(':') + 1)];
    const chosen = themes.find((x) => x.name === key);
    const used = kind === 'widget' ? withParts([key]) : kind === 'layout' ? withParts(widgets.flatMap((w) => (w.data.def ? [w.data.def] : []))) : [];
    const layout = kind === 'layout' ? widgets.map((w) => { const { text, todos, days, vars, items, ...data } = w.data; return { ...w, data }; }) : undefined;
    try {
      const file = await pack({
        kind: kind as 'widget' | 'theme' | 'layout', id, version_name: version, name: value('name'), author: value('author'), license: value('license'), description: value('description'),
        category: kind === 'widget' ? 'widgets' : kind === 'theme' ? 'themes' : 'layouts', components: used, ...(kind === 'theme' && { theme: chosen }), ...(layout && { layout }), ...(shot && { screenshots: [shot] }),
      }, await signer());
      const check = await openPackage(file);
      if (!check.pkg) return onNotify(check.problem!);
      download(`${id}-${version}`, file);
      onNotify(t('Signed package saved', 'حُفظت الحزمة الموقّعة'));
    } catch {
      onNotify(t('The package could not be signed here.', 'تعذّر توقيع الحزمة هنا.'));
    }
  };

  return (
    <form className={`${card} max-w-xl`} onSubmit={(e) => void submit(e)}>
      <h3 className={heading}>{t('Publish a package', 'انشر حزمة')}</h3>
      <p className={hint}>{t('This makes a signed file you can share. There is no online store to upload to yet. Keep the same id and raise the version to publish an update.', 'يصنع هذا ملفاً موقّعاً تشاركه. لا يوجد متجر على الإنترنت للرفع بعد. أبقِ المعرّف نفسه وارفع رقم الإصدار لنشر تحديث.')}</p>
      <select className={input} value={what} aria-label={t('Content', 'المحتوى')} onChange={(e) => setWhat(e.target.value)}>
        <option value="" className="bg-neutral-900 text-white">{t('Choose what to publish', 'اختر ما تنشره')}</option>
        {all.map((c) => <option key={c.def.id} value={`widget:${c.def.id}`} className="bg-neutral-900 text-white">{t('Widget', 'أداة')}: {c.def.name}</option>)}
        {themes.map((x) => <option key={x.name} value={`theme:${x.name}`} className="bg-neutral-900 text-white">{t('Theme', 'ثيم')}: {x.name}</option>)}
        {widgets.length > 0 && <option value="layout:desktop" className="bg-neutral-900 text-white">{t('This desktop layout', 'تخطيط سطح المكتب هذا')}</option>}
      </select>
      <div className="grid grid-cols-2 gap-1.5">
        <input name="id" className={input} dir="ltr" maxLength={40} placeholder={t('Package id', 'معرّف الحزمة')} aria-label={t('Package id', 'معرّف الحزمة')} />
        <input name="version" className={input} dir="ltr" maxLength={14} defaultValue="1.0.0" aria-label={t('Version', 'الإصدار')} />
        <input name="name" className={input} dir="auto" maxLength={40} placeholder={t('Name', 'الاسم')} aria-label={t('Name', 'الاسم')} />
        <input name="author" className={input} dir="auto" maxLength={40} placeholder={t('Author', 'المؤلف')} aria-label={t('Author', 'المؤلف')} />
        <input name="license" className={input} maxLength={40} placeholder={t('License, for example MIT', 'الرخصة مثل MIT')} aria-label={t('License', 'الرخصة')} />
      </div>
      <textarea name="description" maxLength={600} dir="auto" className={`${input} !h-20 py-1.5`} placeholder={t('Description', 'الوصف')} aria-label={t('Description', 'الوصف')} />
      <label className="flex items-center gap-2 text-[11.5px]">{t('Screenshot (optional)', 'لقطة (اختياري)')}
        <input type="file" accept="image/png,image/jpeg,image/webp" className="min-w-0" onChange={async (e) => {
          const file = e.target.files?.[0];
          setShot('');
          if (!file || file.size > 12_000_000) return;
          try {
            const image = await createImageBitmap(file);
            const scale = Math.min(1, 640 / Math.max(image.width, image.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(image.width * scale));
            canvas.height = Math.max(1, Math.round(image.height * scale));
            canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
            const data = canvas.toDataURL('image/webp', 0.8);
            if (data.length <= 300_000) setShot(data);
          } catch {
            onNotify(t('That picture cannot be used.', 'لا يمكن استخدام هذه الصورة.'));
          }
        }} />
      </label>
      <button type="submit" className={`${button} vyron-accent-soft vyron-accent-ring self-start`}>{t('Sign and save the file', 'وقّع واحفظ الملف')}</button>
    </form>
  );
}
