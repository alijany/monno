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
 * Terms of use (E7-5) — Meta App Review prerequisite; stable URL.
 *
 * ⚠️ Not legally reviewed. The clauses that matter most to get right are §3
 * (we are not a party to the sale — Invariant 7, the traditional path stays
 * open) and §5 (agency obligations around Instagram platform rules).
 */

export const metadata: Metadata = {
  title: `شرایط استفاده | ${brand.name}`,
  description:
    'شرایط استفاده از سرویس نمایش تورها و ابزارهای اینستاگرام آژانس‌ها.',
};

export default function TermsPage() {
  return (
    <LegalDocument
      title="شرایط استفاده"
      intro={`با استفاده از ${brand.name} این شرایط را می‌پذیرید. اگر با بخشی از آن موافق نیستید، لطفاً از سرویس استفاده نکنید.`}
      updatedAt={LEGAL_UPDATED_AT}
    >
      <LegalSection title="۱. سرویس چیست">
        <p>
          {brand.name} دو کار انجام می‌دهد: تورهای آژانس‌های همکار را در یک فهرست
          عمومی نمایش می‌دهد، و به آژانس‌ها ابزار برنامه‌ریزی و انتشار محتوای
          اینستاگرام و پاسخ‌گویی به پیام‌ها و کامنت‌ها می‌دهد.
        </p>
      </LegalSection>

      <LegalSection title="۲. برای مسافران">
        <LegalList
          items={[
            'استفاده از سایت رایگان است و نیازی به حساب کاربری ندارد.',
            'قیمت، تاریخ، ظرفیت و شرایط هر تور را آژانس برگزارکننده اعلام می‌کند. ما آن را همان‌طور که اعلام شده نمایش می‌دهیم و چیزی که اعلام نشده باشد را «نامشخص» می‌نویسیم.',
            'اطلاعات ممکن است تغییر کند. پیش از هر پرداختی، قیمت و ظرفیت را مستقیماً با آژانس تایید کنید.',
          ]}
        />
      </LegalSection>

      <LegalSection title="۳. ما طرف معامله نیستیم">
        <p>
          قرارداد خرید تور میان شما و آژانس برگزارکننده بسته می‌شود.{' '}
          {brand.name} واسطه‌ی فروش نیست، پرداختی دریافت نمی‌کند و کمیسیونی از
          مسافر یا از فروش نمی‌گیرد.
        </p>
        <p>
          مسئولیت اجرای تور، استرداد وجه، ویزا، پرواز و هر تعهد دیگر بر عهده‌ی
          آژانس است. اختلاف‌ها میان شما و آژانس حل‌وفصل می‌شود؛ با این حال
          گزارش قیمت یا ظرفیت نادرست را جدی می‌گیریم و به آن رسیدگی می‌کنیم.
        </p>
      </LegalSection>

      <LegalSection title="۴. جای گرفتن در فهرست">
        <p>
          نمایش در فهرست عمومی رایگان است و با پرداخت قابل خریدن نیست. ترتیب
          نمایش بر اساس معیارهای محصولی مانند تاریخ حرکت و وضعیت ظرفیت است، نه
          پرداخت.
        </p>
      </LegalSection>

      <LegalSection title="۵. برای آژانس‌ها">
        <LegalList
          items={[
            'شما تایید می‌کنید که مجاز به ارائه‌ی خدمات گردشگری هستید و داده‌ی تورهایی که ثبت می‌شود درست و به‌روز است.',
            'اتصال اکانت اینستاگرام از طریق ورود رسمی متا انجام می‌شود؛ استفاده‌ی ما از آن اکانت محدود به همان دسترسی‌هایی است که شما داده‌اید و می‌توانید هر زمان قطعش کنید.',
            'استفاده از سرویس باید مطابق قوانین پلتفرم متا باشد. ارسال پیام تبلیغاتی ناخواسته، جعل هویت یا محتوای خلاف قوانین مجاز نیست.',
            'در نسخه‌ی فعلی، پاسخ‌های تولیدشده پیش از ارسال باید توسط اپراتور تایید شوند. محتوایی که با نام آژانس منتشر یا ارسال می‌شود در نهایت مسئولیت آژانس است.',
            'در صورت نقض این شرایط یا قوانین پلتفرم، دسترسی می‌تواند محدود یا قطع شود.',
          ]}
        />
      </LegalSection>

      <LegalSection title="۶. محدودیت مسئولیت">
        <p>
          سرویس «همان‌گونه که هست» ارائه می‌شود. ما تلاش می‌کنیم داده‌ها دقیق و
          به‌روز بمانند اما تضمینی برای بی‌نقص بودن آن‌ها یا در دسترس بودن
          همیشگی سرویس نمی‌دهیم و مسئول خسارت‌های غیرمستقیم ناشی از استفاده از
          سرویس نیستیم.
        </p>
      </LegalSection>

      <LegalSection title="۷. حریم خصوصی و تغییر شرایط">
        <p>
          نحوه‌ی برخورد با اطلاعات در{' '}
          <Link href="/privacy" className="text-primary hover:underline">
            سیاست حریم خصوصی
          </Link>{' '}
          توضیح داده شده است. این شرایط ممکن است به‌روز شود؛ نسخه‌ی جاری همیشه در
          همین نشانی است.
        </p>
        <p>
          قانون حاکم، قوانین {brand.contact.jurisdiction} است. برای هر پرسشی به{' '}
          <a
            href={`mailto:${brand.contact.email}`}
            className="text-primary hover:underline"
            dir="ltr"
          >
            {brand.contact.email}
          </a>{' '}
          بنویسید.
        </p>
      </LegalSection>
    </LegalDocument>
  );
}
