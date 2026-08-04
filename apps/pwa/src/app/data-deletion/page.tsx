import {
  LegalDocument,
  LEGAL_UPDATED_AT,
  LegalList,
  LegalSection,
} from '@/components/legal/legal.component.document';
import { brand } from '@/config/brand.config';
import type { Metadata } from 'next';
import Link from 'next/link';

/**
 * Data deletion instructions (E7-5).
 *
 * Meta accepts **either** a "Data Deletion Instructions URL" (this page) or a
 * signed-request deletion callback endpoint. The instructions URL is what we
 * submit: the callback would have to delete conversation/message records that
 * don't exist yet (E2-M1), so implementing it now would be a stub that lies.
 * Revisit when the conversation store lands — see docs/engine/e7-public-site.md.
 *
 * ⚠️ Not legally reviewed. The response window promised below (۳۰ روز) is a
 * commitment — keep it aligned with what operations can actually deliver.
 */

export const metadata: Metadata = {
  title: `حذف اطلاعات | ${brand.name}`,
  description:
    'چطور حذف اطلاعات خود را از Veravoy درخواست کنید و دسترسی اینستاگرام را قطع کنید.',
};

export default function DataDeletionPage() {
  return (
    <LegalDocument
      title="حذف اطلاعات"
      intro={`اگر می‌خواهید اطلاعاتی که ${brand.name} درباره‌ی شما نگه می‌دارد حذف شود، این صفحه مسیر آن را توضیح می‌دهد.`}
      updatedAt={LEGAL_UPDATED_AT}
    >
      <LegalSection title="درخواست حذف">
        <p>
          به{' '}
          <a
            href={`mailto:${brand.contact.privacyEmail}?subject=${encodeURIComponent('درخواست حذف اطلاعات')}`}
            className="text-primary hover:underline"
            dir="ltr"
          >
            {brand.contact.privacyEmail}
          </a>{' '}
          ایمیل بزنید و در متن پیام بنویسید:
        </p>
        <LegalList
          items={[
            'موضوع ایمیل: «درخواست حذف اطلاعات».',
            'نام آژانس یا نام کاربری اینستاگرامی که اطلاعات مربوط به آن باید حذف شود.',
            'اگر مسافر هستید و با یکی از آژانس‌ها گفتگو کرده‌اید، نام کاربری اینستاگرام خود و نام آن آژانس.',
          ]}
        />
        <p>
          برای جلوگیری از حذف اطلاعات به دست شخص دیگر، ممکن است لازم باشد
          مالکیت اکانت را تایید کنید. درخواست‌ها حداکثر ظرف ۳۰ روز رسیدگی و
          نتیجه به شما اعلام می‌شود.
        </p>
      </LegalSection>

      <LegalSection title="اگر آژانس هستید">
        <p>با حذف حساب، این موارد پاک می‌شود:</p>
        <LegalList
          items={[
            'اطلاعات آژانس و کاربران پنل شما.',
            'داده‌ی تورهای شما و در نتیجه حذف آن‌ها از فهرست عمومی سایت.',
            'توکن دسترسی اینستاگرام و گفتگوهای ذخیره‌شده‌ی مرتبط با اکانت شما.',
          ]}
        />
        <p>
          اگر فقط می‌خواهید تورهایتان از فهرست عمومی برداشته شود اما حساب باقی
          بماند، همین را در ایمیل بنویسید.
        </p>
      </LegalSection>

      <LegalSection title="قطع دسترسی اینستاگرام، بدون نیاز به ما">
        <p>
          دسترسی داده‌شده به {brand.name} را هر زمان می‌توانید مستقیماً از خود
          اینستاگرام قطع کنید:
        </p>
        <LegalList
          items={[
            'در اپ اینستاگرام: تنظیمات ← امنیت و حریم خصوصی ← برنامه‌ها و وب‌سایت‌ها.',
            `نام ${brand.name} را انتخاب و دسترسی را حذف کنید.`,
          ]}
        />
        <p>
          پس از قطع دسترسی، ما دیگر نمی‌توانیم به اکانت شما وصل شویم و توکن
          ذخیره‌شده بی‌اعتبار می‌شود. برای حذف خود توکن و داده‌هایی که پیش‌تر
          ذخیره شده از سوابق ما، طبق بخش بالا درخواست بدهید.
        </p>
      </LegalSection>

      <LegalSection title="اگر مسافر هستید">
        <p>
          دیدن تورها نیازی به حساب کاربری ندارد و ما اطلاعات شخصی
          بازدیدکنندگان سایت را نگه نمی‌داریم. اگر در اینستاگرام با آژانسی که از
          سرویس ما استفاده می‌کند گفتگو کرده‌اید، پیام‌های آن گفتگو از طرف همان
          آژانس پردازش شده است؛ می‌توانید حذف آن را از ما بخواهید یا مستقیماً از
          خود آژانس.
        </p>
        <p>
          جزئیات بیشتر درباره‌ی داده‌هایی که نگه می‌داریم در{' '}
          <Link href="/privacy" className="text-primary hover:underline">
            سیاست حریم خصوصی
          </Link>{' '}
          آمده است.
        </p>
      </LegalSection>
    </LegalDocument>
  );
}
