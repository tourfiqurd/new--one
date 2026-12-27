import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Loader2,
  MapPin,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { SchoolLogoImage } from '../components/portal/MediaAvatar';
import { ThemeToggleButton } from '../components/ThemeToggleButton';
import { registerInstitutionRequest } from '../services/authApi';
import {
  toBengaliDigits,
  validateInstitutionForm,
  type InstitutionRegistrationInput,
} from '../utils/academic';
import {
  BANGLADESH_DIVISIONS,
  composeBangladeshAddress,
  getDistrictsForDivision,
  isDistrictInDivision,
  isValidDivision,
  isValidImageUrl,
} from '../utils/bangladeshLocations';

const INSTITUTION_TYPES = [
  'স্কুল',
  'কলেজ',
  'স্কুল ও কলেজ',
  'মাদ্রাসা',
  'অন্যান্য শিক্ষাপ্রতিষ্ঠান',
];

const EMPTY_FORM: InstitutionRegistrationInput = {
  institutionName: '',
  eiin: '',
  contactName: '',
  phone: '',
  email: '',
};

type FormErrorKey =
  | keyof InstitutionRegistrationInput
  | 'division'
  | 'district'
  | 'upazila'
  | 'location'
  | 'logoUrl'
  | 'password'
  | 'confirmPassword';

export function RegisterPage() {
  const [institutionType, setInstitutionType] = useState(INSTITUTION_TYPES[0]);
  const [designation, setDesignation] = useState('অধ্যক্ষ / প্রধান শিক্ষক');
  const [logoUrl, setLogoUrl] = useState('');
  const [division, setDivision] = useState('');
  const [district, setDistrict] = useState('');
  const [upazila, setUpazila] = useState('');
  const [locationName, setLocationName] = useState('');
  const [studentCount, setStudentCount] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [form, setForm] = useState<InstitutionRegistrationInput>(EMPTY_FORM);
  const [errors, setErrors] = useState<Partial<Record<FormErrorKey, string>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [applicationId, setApplicationId] = useState('');

  const pwRules = {
    len: password.length >= 8,
    alphaNum: /[A-Za-z]/.test(password) && /\d/.test(password),
    match: password.length > 0 && password === confirmPassword,
  };

  const districtOptions = useMemo(() => getDistrictsForDivision(division), [division]);

  const handleDivisionChange = (nextDivision: string) => {
    setDivision(nextDivision);
    setDistrict('');
    setErrors((prev) => ({ ...prev, division: undefined, district: undefined }));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const validation = validateInstitutionForm(form);
    const nextErrors: Partial<Record<FormErrorKey, string>> = {
      ...validation.errors,
    };

    if (!isValidDivision(division)) {
      nextErrors.division = 'অনুগ্রহ করে বাংলাদেশের একটি বিভাগ নির্বাচন করুন।';
    }
    if (!district || !isDistrictInDivision(division, district)) {
      nextErrors.district = 'অনুগ্রহ করে নির্বাচিত বিভাগের অধীনস্থ একটি জেলা নির্বাচন করুন।';
    }
    if (upazila.trim().length < 2) {
      nextErrors.upazila = 'উপজেলার নাম লিখুন।';
    }
    if (locationName.trim().length < 2) {
      nextErrors.location = 'স্থানের নাম / এলাকার ঠিকানা লিখুন।';
    }

    const trimmedLogo = logoUrl.trim();
    if (trimmedLogo && !isValidImageUrl(trimmedLogo)) {
      nextErrors.logoUrl = 'সঠিক সরাসরি Image URL দিন (http:// বা https:// দিয়ে শুরু)।';
    }

    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      nextErrors.password = 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের এবং অন্তত একটি ইংরেজি অক্ষর ও একটি সংখ্যা থাকতে হবে।';
    }
    if (password !== confirmPassword) {
      nextErrors.confirmPassword = 'পাসওয়ার্ড এবং নিশ্চিতকরণ পাসওয়ার্ড একই হতে হবে।';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const composedAddress = composeBangladeshAddress({
      location: locationName,
      upazila,
      district,
      division,
    });

    setErrors({});
    setSubmitError('');
    setSubmitting(true);
    try {
      const result = await registerInstitutionRequest({
        institutionName: form.institutionName,
        institutionType,
        eiin: form.eiin,
        address: composedAddress,
        division,
        district,
        upazila: upazila.trim(),
        location: locationName.trim(),
        logoUrl: trimmedLogo || undefined,
        studentCount,
        designation,
        principalName: form.contactName,
        principalPhone: form.phone,
        email: form.email,
        password,
        confirmPassword,
      });
      if (!result.ok) {
        setSubmitError(result.message);
        return;
      }
      setApplicationId(result.data?.institutionId || '');
      setSubmitted(true);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'আবেদন জমা দেওয়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#FAFBF7] text-[#0E1B2A] dark:bg-[#0B1510] dark:text-[#EAF4EE]">
      <header className="w-full border-b border-[#E3ECE6] bg-white dark:border-[#233D30] dark:bg-[#0E1B15]">
        <div className="mx-auto flex h-[72px] max-w-[1260px] items-center justify-between gap-4 px-5 sm:px-8">
          <Link to="/" className="flex items-center gap-3 whitespace-nowrap">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#064526] text-white dark:bg-[#118248]">
              <BookOpen className="h-5 w-5" strokeWidth={2} />
            </span>
            <span className="flex flex-col leading-tight">
              <span className="font-display text-[20px] font-bold text-[#064526] dark:text-[#6EE0A0]">
                একাডেমিয়া
              </span>
              <span className="text-[11px] font-medium text-[#5B6B64] dark:text-[#9CB4A7]">
                শিক্ষা প্রতিষ্ঠানের ডিজিটাল সঙ্গী
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-3 sm:gap-4">
            <ThemeToggleButton variant="compact" />
            <Link
              to="/"
              className="hidden items-center gap-1.5 whitespace-nowrap text-[14px] font-semibold text-[#3B4C44] transition-colors hover:text-[#064526] dark:text-[#BFD3C8] dark:hover:text-[#7CE0A8] sm:inline-flex"
            >
              <ArrowLeft className="h-4 w-4" />
              হোমপেজ
            </Link>
            <Link
              to="/login"
              className="whitespace-nowrap rounded-[12px] bg-[#064526] px-4 py-2 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#095530] dark:bg-[#118248] dark:hover:bg-[#149654]"
            >
              লগইন করুন
            </Link>
          </div>
        </div>
      </header>

      <main className="hero-radial-backdrop mx-auto max-w-[1160px] px-5 py-12 sm:px-8">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)]">
          {/* Left info column */}
          <aside className="space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#CBE6D6] bg-[#E2F3E8] px-3.5 py-1 text-[12.5px] font-semibold text-[#0B5932] dark:border-[#2A5942] dark:bg-[#143022] dark:text-[#7CE0A8]">
              <Building2 className="h-3.5 w-3.5" />
              <span>স্কুল, কলেজ ও মাদ্রাসা নিবন্ধন</span>
            </div>
            <h1 className="font-display text-[32px] font-extrabold leading-[1.15] text-[#0E1B2A] dark:text-[#EAF4EE] sm:text-[38px]">
              আপনার প্রতিষ্ঠান নিবন্ধন করুন
            </h1>
            <p className="text-[15.5px] leading-[1.7] text-[#4E6057] dark:text-[#9CB4A7]">
              প্রতিষ্ঠানের প্রাথমিক তথ্য, লোগো URL, EIIN, বাংলাদেশের বিভাগ/জেলা ভিত্তিক ঠিকানা ও পছন্দের পাসওয়ার্ড দিয়ে আবেদন জমা দিন। সুপার এডমিন অনুমোদন করলেই কেবল অধ্যক্ষের অ্যাকাউন্ট তৈরি ও সক্রিয় হবে।
            </p>

            <div className="space-y-3 rounded-[18px] border border-[#DCE5DF] bg-white p-5 text-[14px] text-[#3B4C44] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#BFD3C8]">
              <p className="font-display text-[16px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                নিবন্ধনের পরবর্তী ধাপসমূহ
              </p>
              <ol className="space-y-2.5 text-[13.5px]">
                <li className="flex items-start gap-2.5">
                  <span className="tabular-nums flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#DCF2E4] text-[11px] font-bold text-[#064526] dark:bg-[#1B422E] dark:text-[#7CE0A8]">
                    ১
                  </span>
                  <span>সুপার এডমিন কর্তৃক EIIN ও তথ্য যাচাইকরণ।</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="tabular-nums flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#DCF2E4] text-[11px] font-bold text-[#064526] dark:bg-[#1B422E] dark:text-[#7CE0A8]">
                    ২
                  </span>
                  <span>অনুমোদিত হলে আপনার দেওয়া ইমেইল ও পাসওয়ার্ড দিয়ে অধ্যক্ষের অ্যাকাউন্ট সক্রিয়করণ।</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="tabular-nums flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#DCF2E4] text-[11px] font-bold text-[#064526] dark:bg-[#1B422E] dark:text-[#7CE0A8]">
                    ৩
                  </span>
                  <span>অ্যাডমিট ও রেজাল্ট কার্ডে স্বয়ংক্রিয়ভাবে আপনার প্রতিষ্ঠানের লোগো প্রদর্শন।</span>
                </li>
              </ol>
            </div>
          </aside>

          {/* Right registration form */}
          <section className="rounded-[24px] border border-[#DCE5DF] bg-white p-6 shadow-[0_24px_60px_-28px_rgba(6,69,38,0.16)] dark:border-[#233D30] dark:bg-[#112019] dark:shadow-[0_24px_60px_-28px_rgba(0,0,0,0.6)] sm:p-8">
            {submitted ? (
              <div className="space-y-5 py-6 text-center">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#DCF2E4] text-[#064526]">
                  <CheckCircle2 className="h-8 w-8" />
                </span>
                <div>
                  <h2 className="font-display text-[26px] font-extrabold text-[#0E1B2A] dark:text-[#EAF4EE]">
                    নিবন্ধন আবেদন সফলভাবে জমা হয়েছে
                  </h2>
                  <p className="mx-auto mt-2 max-w-[460px] text-[15px] text-[#4E6057] dark:text-[#9CB4A7]">
                    <strong>{form.institutionName}</strong> ({institutionType}, EIIN:{' '}
                    {toBengaliDigits(form.eiin)})-এর আবেদন যাচাইয়ের জন্য সুপার এডমিনের কাছে সংরক্ষিত হয়েছে।
                    {applicationId && (
                      <>
                        {' '}আবেদন আইডি:{' '}
                        <strong className="font-latin text-[#064526]">{applicationId}</strong>।
                      </>
                    )}{' '}
                    অনুমোদনের পর আপনার নির্ধারিত ইমেইল ও পাসওয়ার্ড দিয়ে অধ্যক্ষের অ্যাকাউন্ট তৈরি ও সক্রিয় করা হবে।
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-2 rounded-[14px] bg-[#064526] px-5 py-3 text-[14.5px] font-semibold text-white hover:bg-[#095530]"
                  >
                    লগইন পেজে যান
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitted(false);
                      setApplicationId('');
                      setSubmitError('');
                      setForm(EMPTY_FORM);
                      setLogoUrl('');
                      setDivision('');
                      setDistrict('');
                      setUpazila('');
                      setLocationName('');
                      setStudentCount('');
                      setPassword('');
                      setConfirmPassword('');
                      setShowPassword(false);
                      setShowConfirmPassword(false);
                    }}
                    className="cursor-pointer rounded-[14px] border border-[#CFDAD3] bg-white px-5 py-3 text-[14.5px] font-semibold text-[#0E1B2A] hover:bg-[#F7FAF8] dark:border-[#2A493A] dark:bg-[#162A21] dark:text-[#EAF4EE] dark:hover:bg-[#1E3A2D]"
                  >
                    নতুন আবেদন করুন
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                <div className="border-b border-[#EDF2EE] dark:border-[#233D30] pb-4">
                  <h2 className="font-display text-[22px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                    প্রতিষ্ঠানের তথ্য
                  </h2>
                  <p className="mt-1 text-[13px] text-[#5B6C64] dark:text-[#9CB4A7]">
                    সকল প্রয়োজনীয় ঘর (*) সঠিকভাবে পূরণ করুন।
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="reg-inst-name"
                      className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]"
                    >
                      প্রতিষ্ঠানের পূর্ণ নাম *
                    </label>
                    <input
                      id="reg-inst-name"
                      type="text"
                      value={form.institutionName}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, institutionName: e.target.value }))
                      }
                      placeholder="আপনার প্রতিষ্ঠানের পূর্ণ নাম লিখুন"
                      className="mt-1.5 w-full rounded-xl border border-[#D4DFD8] bg-[#FAFBF9] px-3.5 py-2.5 text-[14.5px] outline-none focus:border-[#0B6B3A] focus:bg-white dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#6B8778] dark:focus:border-[#6EE0A0] dark:focus:bg-[#112019]"
                    />
                    {errors.institutionName && (
                      <p className="mt-1 text-[12px] text-[#B42318]">
                        {errors.institutionName}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="reg-inst-type"
                      className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]"
                    >
                      প্রতিষ্ঠানের ধরন *
                    </label>
                    <select
                      id="reg-inst-type"
                      value={institutionType}
                      onChange={(e) => setInstitutionType(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-[#D4DFD8] bg-[#FAFBF9] px-3.5 py-2.5 text-[14.5px] outline-none focus:border-[#0B6B3A] focus:bg-white dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#6B8778] dark:focus:border-[#6EE0A0] dark:focus:bg-[#112019]"
                    >
                      {INSTITUTION_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="reg-eiin"
                      className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]"
                    >
                      EIIN নম্বর (৬ সংখ্যা) *
                    </label>
                    <input
                      id="reg-eiin"
                      type="text"
                      value={form.eiin}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, eiin: e.target.value }))
                      }
                      placeholder="120456"
                      className="mt-1.5 w-full rounded-xl border border-[#D4DFD8] bg-[#FAFBF9] px-3.5 py-2.5 text-[14.5px] outline-none focus:border-[#0B6B3A] focus:bg-white dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#6B8778] dark:focus:border-[#6EE0A0] dark:focus:bg-[#112019]"
                    />
                    {errors.eiin && (
                      <p className="mt-1 text-[12px] text-[#B42318]">{errors.eiin}</p>
                    )}
                  </div>

                  {/* School Logo Image URL */}
                  <div className="sm:col-span-2 rounded-2xl border border-[#DCE5DF] bg-[#F8FBF9] p-4 dark:border-[#233D30] dark:bg-[#162A21]">
                    <div className="flex items-start gap-3.5">
                      <SchoolLogoImage
                        src={logoUrl}
                        schoolName={form.institutionName || 'প্রতিষ্ঠান'}
                        size="lg"
                      />
                      <div className="min-w-0 flex-1">
                        <label
                          htmlFor="reg-logo-url"
                          className="flex items-center gap-1.5 text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]"
                        >
                          <ImageIcon className="h-4 w-4 text-[#0B6B3A] dark:text-[#6EE0A0]" />
                          স্কুলের লোগো ইমেজ URL (Logo Image URL)
                        </label>
                        <input
                          id="reg-logo-url"
                          type="url"
                          value={logoUrl}
                          onChange={(e) => {
                            setLogoUrl(e.target.value);
                            setErrors((prev) => ({ ...prev, logoUrl: undefined }));
                          }}
                          placeholder="https://example.com/school-logo.png"
                          className="mt-1.5 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#6B8778] dark:focus:border-[#6EE0A0]"
                        />
                        <p className="mt-1 text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                          সরাসরি ছবির লিংক (http:// বা https://) দিন। এই লোগো স্বয়ংক্রিয়ভাবে আপনার স্কুলের অ্যাডমিট কার্ড ও রেজাল্ট কার্ডে প্রদর্শিত হবে।
                        </p>
                        {errors.logoUrl && (
                          <p className="mt-1 text-[12px] text-[#B42318]">{errors.logoUrl}</p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bangladesh Administrative Address Selection */}
                <div className="border-t border-[#EDF2EE] dark:border-[#233D30] pt-4">
                  <h2 className="flex items-center gap-2 font-display text-[20px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                    <MapPin className="h-5 w-5 text-[#0B6B3A]" />
                    স্কুলের ঠিকানা (বাংলাদেশ)
                  </h2>
                  <p className="mt-0.5 text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                    সরকারি প্রশাসনিক তালিকা অনুযায়ী বিভাগ ও জেলা নির্বাচন করুন এবং উপজেলা ও এলাকার নাম লিখুন।
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="reg-division"
                      className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]"
                    >
                      বিভাগ (Division) *
                    </label>
                    <select
                      id="reg-division"
                      value={division}
                      onChange={(e) => handleDivisionChange(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-[#D4DFD8] bg-[#FAFBF9] px-3.5 py-2.5 text-[14.5px] outline-none focus:border-[#0B6B3A] focus:bg-white dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#6B8778] dark:focus:border-[#6EE0A0] dark:focus:bg-[#112019]"
                    >
                      <option value="">বিভাগ নির্বাচন করুন</option>
                      {BANGLADESH_DIVISIONS.map((div) => (
                        <option key={div} value={div}>
                          {div}
                        </option>
                      ))}
                    </select>
                    {errors.division && (
                      <p className="mt-1 text-[12px] text-[#B42318]">{errors.division}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="reg-district"
                      className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]"
                    >
                      জেলা (District) *
                    </label>
                    <select
                      id="reg-district"
                      value={district}
                      disabled={!division}
                      onChange={(e) => {
                        setDistrict(e.target.value);
                        setErrors((prev) => ({ ...prev, district: undefined }));
                      }}
                      className="mt-1.5 w-full rounded-xl border border-[#D4DFD8] bg-[#FAFBF9] px-3.5 py-2.5 text-[14.5px] outline-none focus:border-[#0B6B3A] focus:bg-white disabled:cursor-not-allowed disabled:bg-[#EEF2EF] disabled:text-[#6E8077] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:focus:border-[#6EE0A0] dark:focus:bg-[#112019] dark:disabled:bg-[#14231C] dark:disabled:text-[#6B8778]"
                    >
                      <option value="">
                        {division ? 'জেলা নির্বাচন করুন' : 'প্রথমে বিভাগ নির্বাচন করুন'}
                      </option>
                      {districtOptions.map((dist) => (
                        <option key={dist} value={dist}>
                          {dist}
                        </option>
                      ))}
                    </select>
                    {errors.district && (
                      <p className="mt-1 text-[12px] text-[#B42318]">{errors.district}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="reg-upazila"
                      className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]"
                    >
                      উপজেলা (Upazila) *
                    </label>
                    <input
                      id="reg-upazila"
                      type="text"
                      value={upazila}
                      onChange={(e) => {
                        setUpazila(e.target.value);
                        setErrors((prev) => ({ ...prev, upazila: undefined }));
                      }}
                      placeholder="আপনার উপজেলার নাম লিখুন"
                      className="mt-1.5 w-full rounded-xl border border-[#D4DFD8] bg-[#FAFBF9] px-3.5 py-2.5 text-[14.5px] outline-none focus:border-[#0B6B3A] focus:bg-white dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#6B8778] dark:focus:border-[#6EE0A0] dark:focus:bg-[#112019]"
                    />
                    {errors.upazila && (
                      <p className="mt-1 text-[12px] text-[#B42318]">{errors.upazila}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="reg-location"
                      className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]"
                    >
                      স্থানের নাম (Location) *
                    </label>
                    <input
                      id="reg-location"
                      type="text"
                      value={locationName}
                      onChange={(e) => {
                        setLocationName(e.target.value);
                        setErrors((prev) => ({ ...prev, location: undefined }));
                      }}
                      placeholder="এলাকা / সড়ক / মহল্লার নাম"
                      className="mt-1.5 w-full rounded-xl border border-[#D4DFD8] bg-[#FAFBF9] px-3.5 py-2.5 text-[14.5px] outline-none focus:border-[#0B6B3A] focus:bg-white dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#6B8778] dark:focus:border-[#6EE0A0] dark:focus:bg-[#112019]"
                    />
                    {errors.location && (
                      <p className="mt-1 text-[12px] text-[#B42318]">{errors.location}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="reg-student-count"
                      className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]"
                    >
                      আনুমানিক শিক্ষার্থী সংখ্যা (ঐচ্ছিক)
                    </label>
                    <input
                      id="reg-student-count"
                      type="text"
                      value={studentCount}
                      onChange={(e) => setStudentCount(e.target.value)}
                      placeholder="১২৪০"
                      className="mt-1.5 w-full rounded-xl border border-[#D4DFD8] bg-[#FAFBF9] px-3.5 py-2.5 text-[14.5px] outline-none focus:border-[#0B6B3A] focus:bg-white dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#6B8778] dark:focus:border-[#6EE0A0] dark:focus:bg-[#112019]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-designation"
                      className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]"
                    >
                      পদবি
                    </label>
                    <input
                      id="reg-designation"
                      type="text"
                      value={designation}
                      onChange={(e) => setDesignation(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-[#D4DFD8] bg-[#FAFBF9] px-3.5 py-2.5 text-[14.5px] outline-none focus:border-[#0B6B3A] focus:bg-white dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#6B8778] dark:focus:border-[#6EE0A0] dark:focus:bg-[#112019]"
                    />
                  </div>
                </div>

                <div className="border-t border-[#EDF2EE] dark:border-[#233D30] pt-4">
                  <h2 className="font-display text-[20px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                    প্রধান / দায়িত্বপ্রাপ্ত ব্যক্তির তথ্য
                  </h2>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="reg-contact"
                      className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]"
                    >
                      পূর্ণ নাম *
                    </label>
                    <input
                      id="reg-contact"
                      type="text"
                      value={form.contactName}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, contactName: e.target.value }))
                      }
                      placeholder="প্রধান শিক্ষক বা দায়িত্বপ্রাপ্ত ব্যক্তির নাম"
                      className="mt-1.5 w-full rounded-xl border border-[#D4DFD8] bg-[#FAFBF9] px-3.5 py-2.5 text-[14.5px] outline-none focus:border-[#0B6B3A] focus:bg-white dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#6B8778] dark:focus:border-[#6EE0A0] dark:focus:bg-[#112019]"
                    />
                    {errors.contactName && (
                      <p className="mt-1 text-[12px] text-[#B42318]">
                        {errors.contactName}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="reg-phone"
                      className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]"
                    >
                      মোবাইল নম্বর *
                    </label>
                    <input
                      id="reg-phone"
                      type="tel"
                      value={form.phone}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, phone: e.target.value }))
                      }
                      placeholder="01711002233"
                      className="mt-1.5 w-full rounded-xl border border-[#D4DFD8] bg-[#FAFBF9] px-3.5 py-2.5 text-[14.5px] outline-none focus:border-[#0B6B3A] focus:bg-white dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#6B8778] dark:focus:border-[#6EE0A0] dark:focus:bg-[#112019]"
                    />
                    {errors.phone && (
                      <p className="mt-1 text-[12px] text-[#B42318]">{errors.phone}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="reg-email"
                      className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]"
                    >
                      ইমেইল ঠিকানা *
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      value={form.email}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, email: e.target.value }))
                      }
                      placeholder="principal@school.edu.bd"
                      className="mt-1.5 w-full rounded-xl border border-[#D4DFD8] bg-[#FAFBF9] px-3.5 py-2.5 text-[14.5px] outline-none focus:border-[#0B6B3A] focus:bg-white dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#6B8778] dark:focus:border-[#6EE0A0] dark:focus:bg-[#112019]"
                    />
                    {errors.email && (
                      <p className="mt-1 text-[12px] text-[#B42318]">{errors.email}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="reg-password"
                      className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]"
                    >
                      পাসওয়ার্ড *
                    </label>
                    <div className="relative mt-1.5">
                      <input
                        id="reg-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          setErrors((prev) => ({
                            ...prev,
                            password: undefined,
                            confirmPassword: undefined,
                          }));
                        }}
                        autoComplete="new-password"
                        placeholder="কমপক্ষে ৮ অক্ষর"
                        className="w-full rounded-xl border border-[#D4DFD8] bg-[#FAFBF9] py-2.5 pl-3.5 pr-10 text-[14.5px] outline-none focus:border-[#0B6B3A] focus:bg-white dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#6B8778] dark:focus:border-[#6EE0A0] dark:focus:bg-[#112019]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-[#5B6C64] dark:text-[#9CB4A7] hover:text-[#064526]"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    {errors.password && (
                      <p className="mt-1 text-[12px] text-[#B42318]">{errors.password}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="reg-confirm-password"
                      className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]"
                    >
                      পাসওয়ার্ড নিশ্চিত করুন *
                    </label>
                    <div className="relative mt-1.5">
                      <input
                        id="reg-confirm-password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                        }}
                        autoComplete="new-password"
                        placeholder="পুনরায় পাসওয়ার্ড লিখুন"
                        className="w-full rounded-xl border border-[#D4DFD8] bg-[#FAFBF9] py-2.5 pl-3.5 pr-10 text-[14.5px] outline-none focus:border-[#0B6B3A] focus:bg-white dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#6B8778] dark:focus:border-[#6EE0A0] dark:focus:bg-[#112019]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={
                          showConfirmPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'
                        }
                        className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-[#5B6C64] dark:text-[#9CB4A7] hover:text-[#064526]"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    {errors.confirmPassword && (
                      <p className="mt-1 text-[12px] text-[#B42318]">
                        {errors.confirmPassword}
                      </p>
                    )}
                  </div>

                  <div className="sm:col-span-2 rounded-xl border border-[#E6EEE9] bg-[#F8FBF9] px-3.5 py-2.5 text-[12px] text-[#4E6057] dark:border-[#233D30] dark:bg-[#162A21] dark:text-[#9CB4A7]">
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      <span className={pwRules.len ? 'font-semibold text-[#064526] dark:text-[#6EE0A0]' : ''}>
                        {pwRules.len ? '✓' : '○'} কমপক্ষে ৮ অক্ষর
                      </span>
                      <span className={pwRules.alphaNum ? 'font-semibold text-[#064526] dark:text-[#6EE0A0]' : ''}>
                        {pwRules.alphaNum ? '✓' : '○'} ইংরেজি অক্ষর ও সংখ্যা
                      </span>
                      <span className={pwRules.match ? 'font-semibold text-[#064526] dark:text-[#6EE0A0]' : ''}>
                        {pwRules.match ? '✓' : '○'} দুই পাসওয়ার্ড একই
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                      প্রতিষ্ঠান অনুমোদিত হওয়ার আগ পর্যন্ত কোনো অ্যাকাউন্ট তৈরি হবে না। অনুমোদনের পর এই ইমেইল ও পাসওয়ার্ড দিয়েই অধ্যক্ষের অ্যাকাউন্ট তৈরি ও সক্রিয় হবে।
                    </p>
                  </div>
                </div>

                {submitError && (
                  <p className="rounded-lg bg-[#FEF3F2] px-3.5 py-2 text-[13px] font-medium text-[#B42318] dark:bg-[#3A1717] dark:text-[#FCA5A5]">
                    {submitError}
                  </p>
                )}

                <div className="flex flex-col items-stretch justify-between gap-3 pt-2 sm:flex-row sm:items-center">
                  <p className="text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                    ইতোমধ্যে নিবন্ধিত?{' '}
                    <Link to="/login" className="font-bold text-[#064526] hover:underline dark:text-[#6EE0A0]">
                      লগইন করুন
                    </Link>
                  </p>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-[#064526] px-6 py-3 text-[15px] font-semibold text-white shadow-[0_10px_20px_-10px_rgba(6,69,38,0.55)] transition-colors hover:bg-[#095530] disabled:cursor-not-allowed disabled:opacity-70 dark:bg-[#118248] dark:hover:bg-[#149654]"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        জমা হচ্ছে...
                      </>
                    ) : (
                      <>
                        নিবন্ধন আবেদন জমা দিন
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
