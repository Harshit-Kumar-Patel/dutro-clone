/** Weighted vendor risk score (1.00 to 3.00) built from the answers in the other tabs. */
export function vendorRiskScore(details: Record<string, string>) {
  const has = (k: string) => !!details[k] && details[k] !== 'Unknown';
  const data = /health|financ|biometric|sensitive|bank|aadhaar|ssn|passport|child/i.test(`${details['Data Categories'] ?? ''} ${details['Data Elements'] ?? ''}`) ? 3 : has('Data Elements') ? 2 : 1.5;
  const vol = ({ '<100': 1, '100-1,000': 1.5, '1,000-10,000': 2, '10,000-1,00,000': 2.5, '1,00,000+': 3 } as Record<string, number>)[details['Volume of Data Subjects'] ?? ''] ?? 2;
  const exposure = Math.min(3, vol + (/Continuous|Daily/.test(details['Frequency of Data Sharing'] ?? '') ? 0.5 : 0));
  const transfer = /Email/i.test(details['Data Sharing Mechanism'] ?? '') ? 3 : /India/i.test(`${details.Geography ?? ''} ${details['Country of Incorporation'] ?? ''}`) ? 1.5 : has('Geography') ? 2.5 : 2;
  const certs = (details['Certifications Obtained'] ?? '').split(/[,;]/).filter((x) => x.trim()).length;
  const control = details['Data Breach in last 12 months'] === 'Yes' ? 3 : certs >= 2 ? 1 : certs === 1 ? 1.5 : details['Incident Response Plan'] === 'Yes' ? 2 : 2.5;
  const dpa = details['Data Processing Agreement (DPA)'] ?? '';
  const legal = dpa === 'Signed' ? 1 : dpa === 'In negotiation' ? 2 : 3;
  const parts = [
    { label: 'Data', weight: 0.25, score: data },
    { label: 'Exposure', weight: 0.2, score: exposure },
    { label: 'Transfer', weight: 0.25, score: transfer },
    { label: 'Control', weight: 0.2, score: control },
    { label: 'Legal', weight: 0.1, score: legal },
  ];
  const total = Math.round(parts.reduce((n, p) => n + p.score * p.weight, 0) * 100) / 100;
  const band = total <= 1.5 ? 'Low' : total <= 2.2 ? 'Medium' : 'High';
  return { total, band, parts };
}

/** A vendor counts as assessed once it has a risk level or its assessment answers produce a score. */
export function vendorAssessment(v: { risk: string; details?: Record<string, string> }) {
  const d = v.details ?? {};
  const answered = ['Data Elements', 'Volume of Data Subjects', 'Data Sharing Mechanism', 'Data Processing Agreement (DPA)'].some((k) => d[k]);
  if (v.risk && v.risk !== 'Not Assessed') return { assessed: true, band: v.risk as 'Low' | 'Medium' | 'High' };
  if (!answered) return { assessed: false, band: null };
  return { assessed: true, band: vendorRiskScore(d).band as 'Low' | 'Medium' | 'High' };
}
