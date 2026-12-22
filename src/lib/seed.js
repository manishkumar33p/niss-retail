// Naye business ke default settings

export const COLLECTIONS = ['parties', 'items', 'accounts', 'vouchers', 'meta'];

export function defaultSettings(name = 'My Business') {
  return {
    id: 'settings',
    companyName: name,
    address: '',
    city: '',
    state: '09',
    pincode: '',
    phone: '',
    email: '',
    gstin: '',
    pan: '',
    bankName: '',
    bankAccount: '',
    bankIfsc: '',
    upiId: '',
    terms: '1. Goods once sold will not be taken back.\n2. Subject to local jurisdiction.\n3. E.&O.E.',
    inclusiveDefault: false,
    roundOff: true,
    invoiceTheme: 'classic',
    printFormat: 'a4',
    logo: '',
    signatureLabel: 'Authorised Signatory',
    prefixes: {},
  };
}
