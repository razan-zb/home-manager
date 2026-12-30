import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './ExpensesPage.css';
import { strings } from '../i18n';

const STORAGE_KEY = 'expenses-page-v1';
const numberFormat = new Intl.NumberFormat('ar', {
    maximumFractionDigits: 2,
});

function today() {
    const date = new Date();
    const pad = (value) => String(value).padStart(2, '0');

    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// نخزن المبالغ كأعداد صحيحة لتجنب أخطاء جمع الكسور.
function toMinorUnits(value) {
    return Math.round(Number(value) * 100);
}

function formatAmount(value) {
    return numberFormat.format(value / 100);
}

function paidFor(expense) {
    return expense.payments.reduce((sum, payment) => sum + payment.amount, 0);
}

function loadExpenses() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
        return { items: Array.isArray(saved) ? saved : [], error: false };
    } catch {
        return { items: [], error: true };
    }
}

export default function ExpensesPage() {
    const t = strings.ar;
    const navigate = useNavigate();
    const [saved] = useState(loadExpenses);
    const [expenses, setExpenses] = useState(saved.items);
    const [month, setMonth] = useState(() => today().slice(0, 7));
    const [openId, setOpenId] = useState(null);
    const [form, setForm] = useState(null);
    const [error, setError] = useState('');
    const [saveError, setSaveError] = useState(false);

    useEffect(() => {
        // لا نستبدل البيانات القديمة إذا تعذرت قراءتها.
        if (saved.error) return;

        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(expenses));
            setSaveError(false);
        } catch {
            setSaveError(true);
        }
    }, [expenses, saved.error]);

    const monthExpenses = expenses.filter((expense) => expense.month === month);
    const remaining = monthExpenses.reduce(
        (sum, expense) => sum + expense.total - paidFor(expense),
        0,
    );
    const paidThisMonth = expenses
        .flatMap((expense) => expense.payments)
        .filter((payment) => payment.date.slice(0, 7) === month)
        .reduce((sum, payment) => sum + payment.amount, 0);

    function openForm(mode, expense, payment) {
        setError('');
        setForm({
            mode,
            month,
            expenseId: expense?.id,
            paymentId: payment?.id,
            name: expense?.name ?? '',
            amount: payment
                ? String(payment.amount / 100)
                : mode === 'edit-expense'
                    ? String(expense.total / 100)
                    : '',
            note: payment?.note ?? (mode === 'edit-expense' ? expense.note : ''),
            date: payment?.date ?? today(),
            alreadyPaid: false,
        });
    }

    function changeForm(event) {
        const { name, value, type, checked } = event.target;
        setError('');
        setForm((current) => ({
            ...current,
            [name]: type === 'checkbox' ? checked : value,
        }));
    }

    function submit(event) {
        event.preventDefault();

        const amount = toMinorUnits(form.amount);
        const note = form.note.trim();
        const name = form.name.trim();

        if (!Number.isSafeInteger(amount) || amount <= 0) {
            setError('حط مبلغ أكبر من صفر.');
            return;
        }

        if (isExpenseForm && !name) {
            setError('اكتب اسم المصروف.');
            return;
        }

        if (form.mode === 'new-expense') {
            const id = crypto.randomUUID();

            setExpenses((current) => [...current, {
                id,
                month: form.month,
                name,
                total: amount,
                note,
                payments: form.alreadyPaid
                    ? [{
                        id: crypto.randomUUID(),
                        amount,
                        date: form.date,
                        note: '',
                    }]
                    : [],
            }]);
            setOpenId(id);
        } else {
            const expense = expenses.find((item) => item.id === form.expenseId);
            if (!expense) return;

            let updated;

            if (form.mode === 'edit-expense') {
                if (amount < paidFor(expense)) {
                    setError('المبلغ الكلي ما بقدر يكون أقل من مجموع الدفعات. عدّل الدفعات أول.');
                    return;
                }
                updated = { ...expense, name, total: amount, note };
            } else {
                const otherPayments = expense.payments.filter(
                    (payment) => payment.id !== form.paymentId,
                );
                const paidWithoutThisPayment = otherPayments.reduce(
                    (sum, payment) => sum + payment.amount,
                    0,
                );

                if (paidWithoutThisPayment + amount > expense.total) {
                    setError('مجموع الدفعات ما بقدر يتجاوز المبلغ الكلي.');
                    return;
                }

                const payment = {
                    id: form.paymentId ?? crypto.randomUUID(),
                    amount,
                    date: form.date,
                    note,
                };

                updated = {
                    ...expense,
                    payments: form.paymentId
                        ? expense.payments.map((item) =>
                            item.id === payment.id ? payment : item,
                        )
                        : [...expense.payments, payment],
                };
            }

            setExpenses((current) =>
                current.map((item) => item.id === updated.id ? updated : item),
            );
            setOpenId(updated.id);
        }

        setForm(null);
    }

    const isExpenseForm =
        form?.mode === 'new-expense' || form?.mode === 'edit-expense';
    const showDate = form && (!isExpenseForm || form.alreadyPaid);

    const formTitles = {
        'new-expense': 'مصروف جديد',
        'edit-expense': 'تعديل المصروف',
        'new-payment': 'تسجيل دفعة',
        'edit-payment': 'تعديل الدفعة',
    };

    return (
        <div className="app expenses" dir="rtl">
            <header className="app__header">
                <div className="expenses__top">
                    <button
                        type="button"
                        className="app__lang"
                        aria-label="الرجوع للصفحة الرئيسية"
                        onClick={() => navigate('/')}
                    >
                        →
                    </button>

                    <label className="expenses__month">
                        الشهر والسنة
                        <input
                            type="month"
                            dir="ltr"
                            required
                            value={month}
                            onChange={(event) => {
                                if (!event.target.value) return;
                                setMonth(event.target.value);
                                setForm(null);
                                setOpenId(null);
                            }}
                        />
                    </label>
                </div>

                <h1 className="app__title">{t.expensesPageTitle}</h1>

                <div className="expenses__summary" aria-live="polite">
                    <div className="expenses__stat expenses__stat--debt">
                        <span>الدين المتبقي</span>
                        <strong>{formatAmount(remaining)}</strong>
                    </div>
                    <div className="expenses__stat expenses__stat--paid">
                        <span>المدفوع هذا الشهر</span>
                        <strong>{formatAmount(paidThisMonth)}</strong>
                    </div>
                </div>
            </header>

            <main className="app__body expenses__body">
                {(saved.error || saveError) && (
                    <p className="expenses__error" role="alert">
                        {saved.error
                            ? 'تعذرت قراءة المصاريف المحفوظة. أي تغييرات حالياً مش رح تنحفظ.'
                            : 'تعذّر حفظ التغييرات على هالمتصفح.'}
                    </p>
                )}

                <div className="expenses__toolbar">
                    <h2>مصاريف الشهر</h2>
                    <button
                        type="button"
                        className="expenses__primary"
                        onClick={() => openForm('new-expense')}
                    >
                        + مصروف جديد
                    </button>
                </div>

                {form && (
                    <form className="expenses__form" onSubmit={submit}>
                        <h3>{formTitles[form.mode]}</h3>

                        {isExpenseForm && (
                            <label>
                                اسم المصروف
                                <input
                                    name="name"
                                    value={form.name}
                                    onChange={changeForm}
                                    placeholder="مثلاً: البنك"
                                    required
                                />
                            </label>
                        )}

                        <label>
                            {isExpenseForm ? 'المبلغ الكلي' : 'مبلغ الدفعة'}
                            <input
                                name="amount"
                                type="number"
                                min="0.01"
                                step="0.01"
                                inputMode="decimal"
                                value={form.amount}
                                onChange={changeForm}
                                required
                            />
                        </label>

                        {form.mode === 'new-expense' && (
                            <label className="expenses__checkbox">
                                <input
                                    name="alreadyPaid"
                                    type="checkbox"
                                    checked={form.alreadyPaid}
                                    onChange={changeForm}
                                />
                                مدفوع بالكامل
                            </label>
                        )}

                        {showDate && (
                            <label>
                                تاريخ الدفع
                                <input
                                    name="date"
                                    type="date"
                                    value={form.date}
                                    onChange={changeForm}
                                    required
                                />
                            </label>
                        )}

                        <label>
                            {isExpenseForm ? 'ملاحظة المصروف' : 'ملاحظة الدفعة'}
                            <textarea
                                name="note"
                                rows={2}
                                value={form.note}
                                onChange={changeForm}
                            />
                        </label>

                        {error && (
                            <p className="expenses__error" role="alert">{error}</p>
                        )}

                        <div className="expenses__actions">
                            <button className="expenses__primary" type="submit">
                                حفظ
                            </button>
                            <button type="button" onClick={() => setForm(null)}>
                                إلغاء
                            </button>
                        </div>
                    </form>
                )}

                {monthExpenses.length === 0 ? (
                    <p className="list__empty">ما في مصاريف مسجلة لهالشهر.</p>
                ) : (
                    <ul className="expenses__list">
                        {monthExpenses.map((expense) => {
                            const left = expense.total - paidFor(expense);
                            const settled = left === 0;
                            const expanded = openId === expense.id;

                            return (
                                <li
                                    key={expense.id}
                                    className={`expenses__item${settled ? ' expenses__item--paid' : ''}`}
                                >
                                    <button
                                        type="button"
                                        className={`expenses__row ${expanded ? 'is-open' : ''}`}
                                        aria-expanded={expanded}
                                        onClick={() => setOpenId(expanded ? null : expense.id)}
                                    >
                                        <strong className="expenses__name">{expense.name}</strong>

                                        <span className="expenses__total">
                                            <small>الكلي</small>
                                            {formatAmount(expense.total)}
                                        </span>

                                        <span className={`expenses__status ${settled ? 'is-settled' : 'is-pending'}`}>
                                            {settled ? 'مدفوع بالكامل' : `الباقي: ${formatAmount(left)}`}
                                        </span>

                                        <span className="expenses__chevron" aria-hidden="true">
                                            {expanded ? '▴' : '▾'}
                                        </span>
                                    </button>


                                    {expanded && (
                                        <div className="expenses__details">
                                            {expense.note && <p>{expense.note}</p>}

                                            <div className="expenses__actions">
                                                {left > 0 && (
                                                    <button
                                                        type="button"
                                                        className="expenses__primary"
                                                        onClick={() => openForm('new-payment', expense)}
                                                    >
                                                        تسجيل دفعة
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => openForm('edit-expense', expense)}
                                                >
                                                    تعديل المصروف
                                                </button>
                                            </div>

                                            <h3>سجل الدفعات</h3>
                                            {expense.payments.length === 0 ? (
                                                <p>لسه ما في دفعات.</p>
                                            ) : (
                                                <ul className="expenses__payments">
                                                    {[...expense.payments]
                                                        .sort((a, b) => b.date.localeCompare(a.date))
                                                        .map((payment) => (
                                                            <li key={payment.id}>
                                                                <strong>{formatAmount(payment.amount)}</strong>
                                                                <time dateTime={payment.date} dir="ltr">
                                                                    {payment.date}
                                                                </time>
                                                                {payment.note && <span>{payment.note}</span>}
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openForm('edit-payment', expense, payment)}
                                                                >
                                                                    تعديل الدفعة
                                                                </button>
                                                            </li>
                                                        ))}
                                                </ul>
                                            )}
                                        </div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </main>
        </div>
    );
}
