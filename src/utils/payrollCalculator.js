/** Company-wide payroll settings and generic formulas */

export const COMPANY = {
  name: 'GENAIXIS Labs Pvt Ltd',
  address: [
    'Ground Floor, Krishe Emerald, Kondapur,',
    'Laxmi Cyber City, Whitefields, HITEC City,',
    'Hyderabad,Telangana 500081',
  ],
  phone: '+8466932302',
  website: 'www.genaixis.com',
};

/**
 * Annexure-A salary split (share of gross earnings / salary gross):
 * Basic 25/47 · HRA 11/47 · Special allowance 11/47
 */
export const SALARY_SPLIT = {
  basicNumerator: 25,
  hraNumerator: 11,
  specialNumerator: 11,
  denominator: 47,
};

/** PF is 12% of basic; pfBasicCap null = no cap (full basic), e.g. offer/CTC annexure */
export const PAYROLL_DEFAULTS = {
  pfRate: 0.12,
  pfBasicCap: null,
  professionalTax: 200,
};

export function proRate(monthlyAmount, paidDays, totalDays) {
  const paid = Number(paidDays) || 0;
  const total = Number(totalDays) || 30;
  if (total <= 0) return 0;
  return Math.round((Number(monthlyAmount) || 0) * paid / total);
}

export function formatInr(amount) {
  return Number(amount || 0).toLocaleString('en-IN');
}

export function pfWageFromBasic(basic, pfBasicCap = PAYROLL_DEFAULTS.pfBasicCap) {
  const cap = pfBasicCap == null ? null : Number(pfBasicCap);
  if (cap == null || Number.isNaN(cap) || cap <= 0) {
    return Math.round(Number(basic) || 0);
  }
  return Math.min(Math.round(Number(basic) || 0), cap);
}

export function splitSalaryGross(salaryGrossMonthly) {
  const gross = Math.round(Number(salaryGrossMonthly) || 0);
  if (gross <= 0) {
    return { basic: 0, hra: 0, specialAllowance: 0 };
  }

  const { basicNumerator, hraNumerator, denominator } = SALARY_SPLIT;
  const basic = Math.round((gross * basicNumerator) / denominator);
  const hra = Math.round((gross * hraNumerator) / denominator);
  const specialAllowance = gross - basic - hra;

  return { basic, hra, specialAllowance };
}

/**
 * Monthly total gross / CTC includes employer PF.
 * Gross earnings = CTC − employer PF; employer PF = 12% × basic; basic = 25/47 of gross earnings.
 */
export function deriveSalaryGrossFromTotal(
  totalGross,
  pfRate = PAYROLL_DEFAULTS.pfRate,
) {
  const ctc = Math.round(Number(totalGross) || 0);
  if (ctc <= 0) {
    return { totalGrossMonthly: 0, salaryGrossMonthly: 0, employerPfMonthly: 0 };
  }

  const rate = Number(pfRate) || 0;
  const { denominator, basicNumerator } = SALARY_SPLIT;
  const ctcFactor = denominator + basicNumerator * rate;

  let salaryGross = Math.round((ctc * denominator) / ctcFactor);

  for (let i = 0; i < 10; i += 1) {
    const { basic } = splitSalaryGross(salaryGross);
    const employerPf = Math.round(basic * rate);
    const next = ctc - employerPf;
    if (next === salaryGross) break;
    salaryGross = next;
  }

  const { basic } = splitSalaryGross(salaryGross);
  const employerPfMonthly = Math.round(basic * rate);

  return {
    totalGrossMonthly: ctc,
    salaryGrossMonthly: ctc - employerPfMonthly,
    employerPfMonthly,
  };
}

/**
 * Payroll formulas (Annexure-A):
 * CTC (monthly total gross) → minus employer PF (12% of basic) → gross earnings
 * Basic = gross × 25/47 · HRA = gross × 11/47 · Special = remainder
 * Employee PF = 12% of basic (optional statutory cap via pfBasicCap)
 * Net salary = gross payable − employee PF − professional tax
 */
export function computePayslipBreakdown({
  grossMonthly,
  paidDays,
  totalDays,
  pfRate = PAYROLL_DEFAULTS.pfRate,
  pfBasicCap = PAYROLL_DEFAULTS.pfBasicCap,
  professionalTax = PAYROLL_DEFAULTS.professionalTax,
}) {
  const rate = Number(pfRate) || 0;
  const pt = Math.round(Number(professionalTax) || 0);
  const paid = Number(paidDays) || 0;
  const total = Number(totalDays) || 30;

  const { totalGrossMonthly, salaryGrossMonthly, employerPfMonthly } = deriveSalaryGrossFromTotal(
    grossMonthly,
    rate,
  );

  const { basic, hra, specialAllowance } = splitSalaryGross(salaryGrossMonthly);

  const payableBasic = proRate(basic, paid, total);
  const payableHra = proRate(hra, paid, total);
  const payableSpecial = proRate(specialAllowance, paid, total);

  const grossPayable = payableBasic + payableHra + payableSpecial;

  const pfWageMonthly = pfWageFromBasic(basic, pfBasicCap);
  const employeePfMonthly = Math.round(pfWageMonthly * rate);
  const employeePfPayable = proRate(employeePfMonthly, paid, total);
  const employerPfPayable = proRate(employerPfMonthly, paid, total);

  const earnings = {
    basic: { label: 'Basic Salary', monthly: basic, payable: payableBasic },
    hra: { label: 'House Rent Allowance (HRA)', monthly: hra, payable: payableHra },
    specialAllowance: {
      label: 'Special Allowance',
      monthly: specialAllowance,
      payable: payableSpecial,
    },
  };

  const employeePF = {
    label: 'Employee PF (B)',
    monthly: employeePfMonthly,
    payable: employeePfPayable,
  };
  const professionalTaxRow = {
    label: 'Professional Tax (C)',
    monthly: pt,
    payable: pt,
  };

  const totalDeductionsMonthly = employeePfMonthly + pt;
  const totalDeductionsPayable = employeePfPayable + pt;

  const netMonthly = salaryGrossMonthly - totalDeductionsMonthly;
  const netPayable = grossPayable - totalDeductionsPayable;

  return {
    totalGrossMonthly,
    grossMonthly: salaryGrossMonthly,
    grossPayable,
    paidDays: paid,
    totalDays: total,
    pfRate: rate,
    professionalTax: pt,
    employerPfMonthly,
    employerPfPayable,
    earnings,
    deductions: { employeePF, professionalTax: professionalTaxRow },
    totalDeductionsMonthly,
    totalDeductionsPayable,
    netMonthly,
    netPayable,
  };
}

export const DEFAULT_SALARY = {
  grossMonthly: 0,
  pfRate: PAYROLL_DEFAULTS.pfRate,
  professionalTax: PAYROLL_DEFAULTS.professionalTax,
  employeeCode: '',
  uan: '',
  bankName: '',
  bankAccount: '',
};