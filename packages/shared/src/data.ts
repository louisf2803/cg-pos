
import type { ManagedOutlet, OutletInfo, OutletOptions, TaxSettings } from './outlet';
import type { NonCashReconciliationRecord, SaveReconciliationInput } from './reconcile';
import type { CustomerDepositBalance, CustomerDepositEntry } from './deposit-report';
import type { SalesInvoice, SalesInvoiceInput, SalesInvoicePayInput } from './sales-invoice';
import type { OutletComparisonRow } from './outlet-compare';
import type { GatewayTransaction } from './qris-report';
import type { PaymentMethodAccount } from './payment-accounts';
import type { SalesDocType, SalesDocument, SalesDocumentInput } from './sales-documents';
import type { Campaign, CampaignInput, CampaignRecipient } from './crm-campaign';
import type { Channel, ChannelPrice, TimePrice, TimePriceInput } from './channel-prices';
import type { ProductionRun, ProductionRunInput, ProductionTemplate, ProductionTemplateInput } from './production';
import type { LabelPaper, LabelPaperInput } from './label-paper';
import type { Appointment, AppointmentInput } from './appointment';
import type { DepositPackage, DepositRefundRecord, DepositSaleRecord } from './deposit';
import type { ProductPhotoInput } from './photo';
import type { RoleDefinition } from './permission-matrix';
import type { PurchasePriceInput, PurchasePriceMapping, PurchasePriceSuggestion } from './purchase-price';
import type { StockRequest, StockRequestInput, StockRequestStatus } from './stock-requests';
import type { ApprovalInput, ApprovalRequest, ApprovalStatus, RecurringBill, RecurringBillInput, RecurringBillRun } from './bills';
import type { AssetDepreciationEntry, DepreciationRunResult, FixedAsset, FixedAssetDisposalInput, FixedAssetInput } from './fixed-assets';
import type { StaffAccount } from './tasks';
import type { PsBoard, PsBookingRow, PsSessionRow } from './ps-schedule';
import type { PsBill } from './ps-bill';
import type { PsGroupPrices, PsPackage, PsPackageInput, PsSettings, PsStation, PsStationInput } from './ps';
import type { TaskGateItem, TaskPhase, TaskRun, TaskTemplate, TaskTemplateInput } from './tasks';
import type { IngredientUnavailable, IngredientUnavailableInput, UnavailableProduct } from './availability';
import type { CollectiveLeave, CollectiveLeaveInput, EmployeeProfile, EmployeeProfileInput } from './hr-profile';
import type { AttendanceSettings, AttendanceSettingsInput, EmployeeHr, EmployeeHrInput, EmployeeNotification, EmployeeNotificationInput, EmployeeType, EmployeeTypeInput, JobLevel, JobLevelInput, OrgUnit, OrgUnitInput } from './hr';
import type { CashAdvance, CashAdvanceInput, EmployeeCompensation, EmployeeIncident, EmployeeIncidentInput, PayrollRecord, PayrollRecordInput, PayrollRules, WeeklySchedule } from './payroll';
import type { LoyaltyEntry, LoyaltyRules, LoyaltyProductReward } from './loyalty';
import type { Account, AccountInput, BalanceSheetTotals, CashFlow, Journal, JournalInput, JournalSummary, Ledger, PayableRow, StatementRow, TrialRow } from './finance';
import type { PayAccount, PurchaseInvoice, PurchaseInvoiceInput, PurchaseInvoiceSummary, PurchaseItem, PurchaseOrder, PurchaseOrderInput, PurchaseOrderSummary, PurchasePayInput, PurchaseReceiveInput, Supplier, SupplierInput } from './purchasing';
import type { StockFilter, StockItem, StockMove, StockOpname, StockOpnameInput, StockOpnameSummary, StockPostInput, StockMoveEntry, StockMoveKind } from './stock';
import type { KitchenStatus, KitchenTicket } from './kitchen';
import type { PrintStation, PrintStationInput, SentLine } from './station';
import type { NotePreset, NotePresetInput } from './notes';
import type { AuthCodePermission, AuthCodeRow, IssuedAuthCode } from './auth-code';
import type { ActivityQuery, ActivityRow } from './activity';
import type { TableLayoutDoc } from './table-layout-sync';
import type { RecipeIngredient, RecipeLine, RecipeProduct, RecipeSchedule, RecipeScheduleInput } from './recipe';
import type { DiscountUse } from './promo-report';
import type { StockLocation, StockTransfer, StockTransferInput } from './stock-transfer';
import type { ProductUnitInput, ProductUnitRow } from './product-unit';
import type { CustomerGroup, CustomerGroupMember, GroupProductTieredPricing, TieredPriceRule } from './tiered-pricing';
import type { PriceSchedule } from './price-schedule';
import type { PaymentMethodConfig, PaymentChannelKind } from './payment-methods';
import type {
  Bundle, BundleInput, Category, Coupon, CouponInput, Customer, Promotion, PromotionInput, CustomerInput, CatalogInput, ExtraGroup, ExtraGroupInput, ProductVariantsSetup, Department, Refund, RefundInput, DiningTable, Floor, TableStatus, CatalogProduct, Employee, EmployeeInput, ManagedEmployee, OrderDraft, Order, OutletContext, PaymentInput, PaymentMethod, Product, ProductInput,
  SalesRange, SalesSummary, Shift, ShiftReport, CashMovement, AttendanceInput, AttendanceOpen, AttendanceRecord, PriceChange,
} from './types';
import type { ShiftReportRow } from './shift-report';

/**
 * Satu-satunya pintu data untuk dashboard dan POS. Implementasi:
 *  - createFakeData(): di memori, untuk pengembangan dan tes
 *  - (nanti, /replica-backend) createSupabaseData(): memanggil tabel + sync_push/sync_pull
 * Tanda tangan ini tidak berubah saat implementasi diganti, jadi kode layar tidak ikut berubah.
 */
export interface DataLayer {
  getContext(): Promise<OutletContext>;
  /** Informasi dan pengaturan outlet untuk layar Pengaturan outlet. */
  getOutletSettings(): Promise<{ info: OutletInfo; options: OutletOptions }>;
  /** Informasi bisnis, rekening, kontak, dan logo outlet. Hanya pemilik/admin organisasi. */
  saveOutletInfo(input: {
    name: string;
    address: string;
    phone: string;
    email?: string;
    taxIdNumber?: string;
    businessType?: string;
    outletGroup?: string;
    logoUrl?: string;
    bankName?: string;
    bankAccountNumber?: string;
    bankAccountName?: string;
  }): Promise<void>;
  /** Daftar seluruh outlet dalam organisasi. */
  listOutlets(): Promise<ManagedOutlet[]>;
  /** Tambah atau perbarui data outlet. */
  saveOutlet(input: {
    id?: string;
    code?: string;
    name: string;
    address?: string;
    phone?: string;
    email?: string;
    timezone?: string;
    isActive?: boolean;
    outletGroup?: string;
    bankName?: string;
    bankAccountNumber?: string;
    bankAccountName?: string;
  }): Promise<ManagedOutlet>;
  /** Daftar nama grup outlet yang tersedia. */
  listOutletGroups(): Promise<string[]>;
  /** Peta karyawan -> id outlet tempat mereka bekerja (migrasi 0157). Hanya pengelola. */
  listEmployeeOutlets(): Promise<Record<string, string[]>>;
  /** Ganti daftar outlet seorang karyawan. Kasir wajib punya minimal satu outlet; pemilik/manajer boleh kosong (= semua outlet). Hanya pengelola. */
  setEmployeeOutlets(employeeId: string, outletIds: string[]): Promise<void>;
  /** Biaya layanan, pembulatan, aturan kasir, catatan kaki struk. Pemilik dan manajer. */
  saveOutletOptions(input: OutletOptions): Promise<void>;
  /** Pajak PB1: nyala/mati, nama, tarif, harga termasuk pajak atau tidak. */
  getTaxSettings(): Promise<TaxSettings>;
  /** Pemilik dan manajer. Berlaku untuk pesanan baru; kasir memuat ulang saat dibuka. */
  saveTaxSettings(input: TaxSettings): Promise<void>;
  listFloors(): Promise<Floor[]>;
  saveFloor(input: { id?: string; name: string; kind?: 'cafe' | 'ps' }): Promise<Floor>;
  /** Hapus lantai beserta mejanya. Ditolak bila ada meja yang sedang dipakai pesanan. */
  deleteFloor(id: string): Promise<void>;
  /** Station rental PS di outlet ini: meja pada lantai berjenis PS beserta tarif, pita jam, game (migrasi 0158). Dibaca semua anggota. */
  listPsStations(): Promise<PsStation[]>;
  /** Simpan tarif, pita jam, game, dan status perawatan satu station. Pengelola. */
  savePsStation(input: PsStationInput): Promise<void>;
  /** Sesi sewa dan booking PS dalam rentang waktu (ISO UTC) untuk outlet ini; booking belum lunas yang lewat batas dihanguskan server. Dibaca semua anggota. */
  psBoard(range: { from: string; to: string }): Promise<PsBoard>;
  /** Kirim satu sesi (idempoten menurut id; server hanya menerima rev lebih besar). Galat: station sedang dipakai. */
  psSaveSession(row: PsSessionRow): Promise<{ accepted: boolean }>;
  /** Kirim satu booking. Galat: bentrok dengan booking atau sesi lain; karyawan berperan kasir lewat aplikasi HP ditolak. */
  psSaveBooking(row: PsBookingRow): Promise<{ accepted: boolean }>;
  /** Baris nota PS: menurut nomor baris, atau semua baris item bebas pada nota yang dibuka dalam rentang waktu. */
  psBills(q: { ids: string[] } | { from: string; to: string }): Promise<PsBill[]>;
  /** Semua sesi (menurut mulai dihitung) dan booking (menurut jam mulai) dalam rentang, termasuk yang dibatalkan dan hangus. */
  psHistory(range: { from: string; to: string }): Promise<PsBoard>;
  listPsPackages(): Promise<PsPackage[]>;
  savePsPackage(input: PsPackageInput): Promise<PsPackage>;
  deletePsPackage(id: string): Promise<void>;
  /** Tenggang awal, batas hangus booking, dan teks pesan booking untuk outlet ini. */
  getPsSettings(): Promise<PsSettings>;
  savePsSettings(input: PsSettings): Promise<void>;
  listTables(): Promise<DiningTable[]>;
  saveTable(input: { id?: string; floorId: string | null; name: string }): Promise<DiningTable>;
  /** Hapus meja. Ditolak bila sedang dipakai pesanan. */
  deleteTable(id: string): Promise<void>;
  /** Semua meja dengan pesanan yang sedang memakainya, untuk denah di kasir. */
  listTableStatus(): Promise<TableStatus[]>;
  /** Denah meja kustom outlet ini (posisi, bentuk, dekor, pengaturan meja, meja nonaktif); null bila belum pernah disimpan. Dibaca semua anggota. */
  getTableLayout(): Promise<TableLayoutDoc | null>;
  /** Simpan seluruh dokumen denah (pemilik/admin/manajer); terakhir menyimpan menang. */
  saveTableLayout(doc: TableLayoutDoc): Promise<void>;
  /** Dokumen pengaturan organisasi bernama (migrasi 0144), mis. 'dashboard-prefs'; null bila belum pernah disimpan. Dibaca semua anggota. */
  getOrgDoc(name: string): Promise<TableLayoutDoc | null>;
  /** Simpan dokumen organisasi (pemilik/admin/manajer); terakhir menyimpan menang. */
  saveOrgDoc(name: string, doc: TableLayoutDoc): Promise<void>;
  /** Pindahkan pesanan yang belum dibayar ke meja kosong lain. */
  moveOrderTable(orderId: string, toTableId: string): Promise<Order>;
  /** Satukan item pesanan `fromId` ke pesanan `intoId` (keduanya meja, belum dibayar); pesanan sumber dibatalkan dengan catatan. */
  mergeOrders(input: { intoId: string; fromId: string; authorizedBy: string }): Promise<Order>;
  listCategories(): Promise<Category[]>;
  saveCategory(input: { id?: string; name: string; departmentId?: string | null }): Promise<Category>;
  /** Hapus kategori. Produk di dalamnya menjadi "tanpa kategori". */
  deleteCategory(id: string): Promise<void>;
  /** Jumlah produk (induk dan satuan, bukan bahan) per kategori. */
  categoryProductCounts(): Promise<Record<string, number>>;
  listDepartments(): Promise<Department[]>;
  saveDepartment(input: { id?: string; name: string }): Promise<Department>;
  /** Hapus departemen. Kategori di dalamnya menjadi "tanpa departemen". */
  deleteDepartment(id: string): Promise<void>;
  /** Paket (bundle): daftar, simpan, aktif/nonaktif. Di kasir paket tampil sebagai produk biasa. */
  listBundles(q?: { includeInactive?: boolean }): Promise<Bundle[]>;
  saveBundle(input: BundleInput): Promise<Bundle>;
  setBundleActive(id: string, active: boolean): Promise<void>;
  /** Grup Ekstra (modifier) beserta pilihan dan produk yang memakainya. */
  listExtraGroups(): Promise<ExtraGroup[]>;
  saveExtraGroup(input: ExtraGroupInput): Promise<ExtraGroup>;
  /** Hapus grup. Pesanan lama tetap menyimpan salinan nama dan harga pilihannya. */
  deleteExtraGroup(id: string): Promise<void>;
  /** Varian satu produk: varian yang menempel (urutan, induk, isi yang boleh + tambahan harga) dan takaran stok per kolom induk. */
  getProductVariants(productId: string): Promise<ProductVariantsSetup>;
  /** Simpan seluruh pengaturan varian satu produk sekaligus (menggantikan yang lama). Paling banyak dua induk. */
  saveProductVariants(productId: string, setup: ProductVariantsSetup): Promise<void>;
  listProducts(q?: { categoryId?: string | null; search?: string; includeInactive?: boolean }): Promise<Product[]>;
  getProduct(id: string): Promise<Product | null>;
  /** Id produk sistem "Item bebas" (jual barang tak terdaftar). Nama dan harga tiap baris diisi kasir. Dibuat otomatis bila belum ada. */
  getCustomItemProductId(): Promise<string>;
  saveProduct(input: ProductInput): Promise<Product>;
  setProductActive(id: string, active: boolean): Promise<void>;

  /** Katalog gaya pemilik: satu produk punya banyak varian (S/M/L). Kasir tetap memakai listProducts (satu baris per ukuran). */
  listCatalog(q?: { search?: string; includeInactive?: boolean; categoryId?: string | null }): Promise<CatalogProduct[]>;
  getCatalogProduct(id: string): Promise<CatalogProduct | null>;
  saveCatalogProduct(input: CatalogInput): Promise<CatalogProduct>;
  /** Atur batas persen kasir boleh mengubah harga baris untuk produk-produk ini (satu produk, atau semua variannya). 0 = tidak boleh. Pemilik/admin/manajer. */
  setPriceOverride(productIds: string[], pct: number): Promise<void>;
  /** Menonaktifkan/mengaktifkan produk beserta seluruh variannya. */
  setCatalogActive(id: string, active: boolean): Promise<void>;
  /** Pasang foto produk (null = hapus, termasuk foto varian). Pemilik dan manajer. Foto lama di penyimpanan tidak dihapus. */
  setProductPhoto(productId: string, photo: ProductPhotoInput | null): Promise<CatalogProduct>;

  /** Pelanggan (tanpa yang sudah dihapus), urut nama. `search` mencocokkan nama, nomor telepon, atau kode. */
  listCustomers(q?: { search?: string; limit?: number }): Promise<Customer[]>;
  getCustomer(id: string): Promise<Customer | null>;
  /** Tambah atau ubah. Nomor telepon yang sama dengan pelanggan lain ditolak. */
  saveCustomer(input: CustomerInput): Promise<Customer>;
  /** Hapus lembut: hilang dari daftar, tetapi pesanan lama tetap menyebut namanya. */
  deleteCustomer(id: string): Promise<void>;

  /** Promo (tanpa yang dihapus), urut nama. `activeOnly` = hanya yang aktif (jadwal tidak diperiksa; kasir memeriksanya). */
  listPromotions(q?: { activeOnly?: boolean }): Promise<Promotion[]>;
  savePromotion(input: PromotionInput): Promise<Promotion>;
  /** Hapus lembut; kupon dan pesanan lama yang memakainya tetap utuh. */
  deletePromotion(id: string): Promise<void>;
  /** Kupon beserta jumlah pemakaiannya (dari pesanan yang tidak dibatalkan). */
  listCoupons(promotionId?: string): Promise<Coupon[]>;
  saveCoupon(input: CouponInput): Promise<Coupon>;
  /** Kupon yang sudah pernah dipakai tidak dihapus; nonaktifkan saja. */
  deleteCoupon(id: string): Promise<void>;
  /** Cari kupon dari kode (huruf besar kecil sama). Null bila tidak ada. Pemakaiannya sudah terhitung. */
  findCoupon(code: string): Promise<{ coupon: Coupon; promotion: Promotion } | null>;

  /** Aturan poin loyalti outlet ini (bawaan: mati). */
  getLoyaltyRules(): Promise<LoyaltyRules>;
  /** Pemilik dan manajer. */
  saveLoyaltyRules(rules: LoyaltyRules): Promise<LoyaltyRules>;
  /** Riwayat poin satu pelanggan, terbaru dulu. */
  listLoyaltyLedger(customerId: string, limit?: number): Promise<LoyaltyEntry[]>;
  /** Koreksi poin manual (+ atau -); saldo tidak boleh negatif. Pemilik dan manajer. Mengembalikan saldo baru. */
  adjustPoints(customerId: string, delta: number, note?: string): Promise<number>;

  /** Stok di outlet ini: bahan baku dan barang yang stoknya dilacak. Urut nama. */
  listStock(q?: { search?: string; kind?: StockItem['kind']; status?: StockFilter; locationId?: string }): Promise<StockItem[]>;
  /** Catat stok masuk, keluar, atau terbuang (pemilik dan manajer). Idempoten menurut `id`. Stok boleh minus. Mengembalikan keadaan terbaru. */
  postStock(input: StockPostInput): Promise<StockItem>;
  /** Kartu stok: gerakan satu item, terbaru dulu. */
  listStockMoves(productId: string, q?: { limit?: number }): Promise<StockMove[]>;
  /** Mutasi stok semua barang outlet ini yang terjadi dalam rentang (occurredAt, ISO UTC), terbaru dulu; kinds menyaring jenis (mis. ['waste']). */
  listStockMovesBetween(range: SalesRange, kinds?: StockMoveKind[]): Promise<StockMoveEntry[]>;
  /** Batas stok minimum untuk peringatan (kosong = tanpa peringatan). Pemilik dan manajer. */
  setStockMin(productId: string, min: number | null): Promise<void>;

  /** Opname outlet ini, terbaru dulu. */
  listOpnames(): Promise<StockOpnameSummary[]>;
  getOpname(id: string): Promise<StockOpname | null>;
  /** Buat atau ubah draf (pemilik dan manajer). Jumlah sistem tiap item dicatat saat item itu pertama masuk draf. Opname final tidak bisa diubah. */
  saveOpname(input: StockOpnameInput): Promise<StockOpname>;
  /** Selesaikan draf: stok disesuaikan sebesar selisih (fisik - sistem saat dihitung). Sekali saja. */
  finalizeOpname(id: string): Promise<StockOpname>;
  /** Hanya draf. */
  deleteOpname(id: string): Promise<void>;

  /** Pemasok, urut nama. Nonaktif disembunyikan kecuali diminta. */
  listSuppliers(q?: { includeInactive?: boolean; search?: string }): Promise<Supplier[]>;
  /** Tambah atau ubah pemasok (pemilik dan manajer). */
  saveSupplier(input: SupplierInput): Promise<Supplier>;
  /** Barang yang stoknya dilacak beserta satuan belinya. */
  listPurchaseItems(): Promise<PurchaseItem[]>;
  /** Akun kas dan bank untuk membayar faktur. */
  listPayAccounts(): Promise<PayAccount[]>;
  listPurchaseOrders(): Promise<PurchaseOrderSummary[]>;
  getPurchaseOrder(id: string): Promise<PurchaseOrder | null>;
  /** Buat atau ubah PO (draf atau dipesan). Yang sudah diterima atau dibatalkan tidak bisa diubah. */
  savePurchaseOrder(input: PurchaseOrderInput): Promise<PurchaseOrder>;
  listPurchaseInvoices(q?: { supplierId?: string; status?: PurchaseInvoice['status'] }): Promise<PurchaseInvoiceSummary[]>;
  getPurchaseInvoice(id: string): Promise<PurchaseInvoice | null>;
  /** Buat faktur (idempoten menurut id): stok masuk untuk yang diterima, hutang dibukukan. Bila dari PO, PO ditandai diterima. */
  createPurchaseInvoice(input: PurchaseInvoiceInput): Promise<PurchaseInvoice>;
  /** Penerimaan lanjutan untuk faktur yang belum lengkap. Idempoten menurut id. */
  receivePurchase(input: PurchaseReceiveInput): Promise<PurchaseInvoice>;
  /** Bayar faktur (sebagian atau lunas). Idempoten menurut id. */
  payPurchase(input: PurchasePayInput): Promise<PurchaseInvoice>;
  /** Batalkan faktur pembelian (status void, pembalikan stok diterima, kembalikan status PO bila ada). */
  cancelPurchaseInvoice(id: string, reason?: string): Promise<PurchaseInvoice>;

  /** Daftar akun (chart of accounts) org ini, urut kode. Nonaktif ikut. */
  listAccounts(): Promise<Account[]>;
  /** Tambah atau ubah akun (pemilik dan manajer). Akun sistem: hanya nama yang boleh diubah. */
  saveAccount(input: AccountInput): Promise<Account>;
  /** Jurnal dalam rentang tanggal (YYYY-MM-DD, kedua ujung termasuk), terbaru dulu. */
  listJournal(q: { from: string; to: string; sourceType?: string; search?: string }): Promise<JournalSummary[]>;
  getJournal(id: string): Promise<Journal | null>;
  /** Jurnal manual atau saldo awal (pemilik dan admin). Harus seimbang. Idempoten menurut id. */
  postJournal(input: JournalInput): Promise<Journal>;
  /** Pembalik untuk jurnal manual atau saldo awal. Jurnal asli menjadi voided. */
  reverseJournal(id: string, reason?: string, date?: string): Promise<Journal>;
  ledger(accountId: string, range: { from: string; to: string }): Promise<Ledger>;
  trialBalance(range: { from: string; to: string }): Promise<TrialRow[]>;
  incomeStatement(range: { from: string; to: string }): Promise<StatementRow[]>;
  balanceSheet(asOf: string): Promise<{ rows: StatementRow[]; totals: BalanceSheetTotals }>;
  cashFlow(range: { from: string; to: string }): Promise<CashFlow>;
  /** Hutang usaha yang belum lunas per faktur pembelian. */
  payablesAging(asOf: string): Promise<PayableRow[]>;

  listEmployees(): Promise<Employee[]>;
  verifyPin(employeeId: string, pin: string): Promise<boolean>;
  /** Atur PIN 6 digit karyawan (khusus owner/manajer). PIN tidak pernah dibaca kembali; hanya hash-nya disimpan di server. */
  setEmployeePin(employeeId: string, pin: string): Promise<void>;
  /** Karyawan yang sedang clock in di outlet perangkat ini (POS memakainya untuk menampilkan siapa yang sudah masuk). */
  attendanceOpen(): Promise<AttendanceOpen[]>;
  /** Clock in dengan PIN karyawan. Jam dari server. Selfie opsional (bucket privat). location = GPS perangkat; bila outlet punya radius absensi mode blokir, tanpa location atau di luar radius ditolak (galat forbidden). Galat: bad_pin, invalid (sudah clock in), not_found, forbidden. */
  attendanceClockIn(employeeId: string, pin: string, photo?: ProductPhotoInput, location?: { lat: number; lng: number }): Promise<{ id: string; clockInAt: string }>;
  /** Clock out dengan PIN karyawan. Galat: bad_pin, invalid (belum clock in). */
  attendanceClockOut(employeeId: string, pin: string, photo?: ProductPhotoInput): Promise<{ id: string; clockInAt: string; clockOutAt: string }>;
  /** Catatan absensi untuk pemilik/manajer (clockInAt dalam rentang), terbaru dulu; employeeId untuk satu karyawan. */
  listAttendance(range: SalesRange, employeeId?: string): Promise<AttendanceRecord[]>;
  /** Koreksi atau tambah catatan (pemilik/manajer). Satu karyawan hanya boleh punya satu catatan yang belum clock out. */
  saveAttendance(input: AttendanceInput): Promise<AttendanceRecord>;
  deleteAttendance(id: string): Promise<void>;
  /**
   * Peran KUSTOM org ini (tabel 0033). Peran bawaan (owner, manager, cashier) tidak disimpan di server: ambil dari
   * createDefaultRoleDefinitions lalu gabungkan dengan mergeRoleOverrides([...bawaan, ...hasil ini]).
   */
  listRoles(): Promise<RoleDefinition[]>;
  /** Simpan peran kustom (baru atau ubah). Peran baru mendapat id UUID dari server: pakai id pada hasil. Hanya pemilik/manajer; ownerAppAccess hanya bisa diaktifkan pemilik/admin. */
  saveRolePermissions(role: RoleDefinition): Promise<RoleDefinition>;
  /** Hapus peran kustom; karyawan yang memakainya kehilangan tautan peran. Peran bawaan ditolak (forbidden). */
  deleteRole(roleId: string): Promise<void>;

  // ----- payroll (khusus pemilik/manajer; kasir dan akun perangkat tidak boleh membaca gaji) -----
  /** Semua karyawan aktif dengan gaji pokok dan tunjangannya (bawaan: tetap, semua nol). */
  listCompensation(): Promise<EmployeeCompensation[]>;
  saveCompensation(input: Omit<EmployeeCompensation, 'employeeName'>): Promise<EmployeeCompensation>;
  /** Jadwal kerja mingguan per karyawan (hari + jam mulai shift, jam lokal outlet). Karyawan tanpa jadwal tidak muncul. */
  listSchedules(): Promise<Record<string, WeeklySchedule>>;
  /** Pengecualian jadwal hasil tukar shift (migrasi 0154) dalam rentang tanggal: karyawan -> tanggal -> jam mulai atau null (libur). Hanya pengelola. */
  listScheduleOverrides(range: { from: string; to: string }): Promise<Record<string, Record<string, string | null>>>;
  saveSchedule(employeeId: string, schedule: WeeklySchedule): Promise<void>;
  /** Aturan payroll org; kunci yang belum diatur memakai nilai bawaan Coffee Ground. */
  getPayrollRules(): Promise<PayrollRules>;
  savePayrollRules(rules: PayrollRules): Promise<PayrollRules>;
  /** Catatan harian dalam rentang tanggal lokal "yyyy-mm-dd" (kedua ujung ikut), terbaru dulu. */
  listIncidents(range: { from: string; to: string }, employeeId?: string): Promise<EmployeeIncident[]>;
  saveIncident(input: EmployeeIncidentInput): Promise<EmployeeIncident>;
  deleteIncident(id: string): Promise<void>;
  // ---- struktur SDM (migrasi 0038); hanya pemilik/manajer. Nama ganda (tanpa beda huruf) = invalid. Menghapus jabatan/unit/tipe melepas tautan karyawan. ----
  listJobLevels(): Promise<JobLevel[]>;
  saveJobLevel(input: JobLevelInput): Promise<JobLevel>;
  deleteJobLevel(id: string): Promise<void>;
  listOrgUnits(): Promise<OrgUnit[]>;
  saveOrgUnit(input: OrgUnitInput): Promise<OrgUnit>;
  deleteOrgUnit(id: string): Promise<void>;
  listEmployeeTypes(): Promise<EmployeeType[]>;
  saveEmployeeType(input: EmployeeTypeInput): Promise<EmployeeType>;
  deleteEmployeeType(id: string): Promise<void>;
  /** Profil SDM semua karyawan yang sudah diatur. */
  listEmployeeHr(): Promise<EmployeeHr[]>;
  saveEmployeeHr(input: EmployeeHrInput): Promise<EmployeeHr>;
  /** Pengaturan lokasi dan radius absensi per outlet (hanya outlet yang sudah diatur). */
  listAttendanceSettings(): Promise<AttendanceSettings[]>;
  saveAttendanceSettings(input: AttendanceSettingsInput): Promise<AttendanceSettings>;
  /** Akun aplikasi karyawan (migrasi 0153): tautan akun Supabase yang sudah dibuat ke karyawan. Hanya pengelola. */
  listStaffAccounts(): Promise<StaffAccount[]>;
  linkStaffAccount(employeeId: string, email: string): Promise<void>;
  unlinkStaffAccount(employeeId: string): Promise<void>;
  /** Buat akun login karyawan (username + kata sandi) di Supabase Auth lewat Edge Function staff-create-account, lalu tautkan; bila sudah tertaut, ganti kata sandinya. Hanya pengelola. */
  createStaffAccount(employeeId: string, username: string, password: string): Promise<{ mode: 'created' | 'reset'; email: string }>;
  /** Tugas harian Opening/Closing (migrasi 0152). Templat per outlet: pengelola menulis, semua anggota membaca. */
  listTaskTemplates(outletId?: string): Promise<TaskTemplate[]>;
  saveTaskTemplate(input: TaskTemplateInput): Promise<TaskTemplate>;
  deleteTaskTemplate(id: string): Promise<void>;
  /** Pastikan baris tugas hari ini ada untuk satu fase (tugas aktif tersalin); mengembalikan id baris. */
  ensureTaskRun(phase: TaskPhase, outletId?: string): Promise<string>;
  /** Tugas hari ini beserta status dan siapa yang mengerjakan, rentang tanggal lokal 'yyyy-mm-dd'. */
  listTaskRuns(q: { from: string; to: string; outletId?: string }): Promise<TaskRun[]>;
  /** Tugas WAJIB yang belum selesai hari ini (opening dan closing): dasar penguncian Tutup kasir. */
  taskGate(outletId?: string): Promise<TaskGateItem[]>;
  /** Selesaikan tugas: centang, atau foto (photoPath = jalur di bucket task-photos). employeeId = karyawan yang mengerjakan (opsional). */
  completeTaskItem(input: { itemId: string; photoPath?: string; employeeId?: string }): Promise<void>;
  /** Tandai tidak bisa dikerjakan dengan alasan (dianggap selesai). */
  skipTaskItem(input: { itemId: string; reason: string; employeeId?: string }): Promise<void>;
  /** Buka lagi tugas yang salah ditandai (pengelola). */
  reopenTaskItem(itemId: string): Promise<void>;
  /** Catat Tutup kasir yang dibuka paksa oleh manajer walau tugas belum selesai. */
  logTaskGateOverride(input: { authorizedBy: string; reason: string; pending: number; outletId?: string }): Promise<void>;
  /** Tautan sementara untuk melihat foto tugas; null bila tidak ada. */
  taskPhotoUrl(path: string): Promise<string | null>;
  /** Bahan habis (migrasi 0150): penanda manual per outlet. Semua anggota boleh membaca; hanya pengelola yang mengubah. */
  listIngredientUnavailable(): Promise<IngredientUnavailable[]>;
  setIngredientUnavailable(input: IngredientUnavailableInput): Promise<void>;
  /** Menu yang tidak tersedia di satu outlet (bawaan: outlet perangkat ini) beserta bahan penyebabnya. */
  listUnavailableProducts(outletId?: string): Promise<UnavailableProduct[]>;
  /** Cuti bersama (migrasi 0149): tanggal libur semua karyawan yang dipotongkan dari jatah tahunan. Hanya pengelola. */
  listCollectiveLeaves(): Promise<CollectiveLeave[]>;
  saveCollectiveLeave(input: CollectiveLeaveInput): Promise<CollectiveLeave>;
  deleteCollectiveLeave(id: string): Promise<void>;
  /** Profil kepegawaian (data diri, tipe pekerjaan, rekening bank). Hanya pengelola. */
  listEmployeeProfiles(): Promise<EmployeeProfile[]>;
  saveEmployeeProfile(input: EmployeeProfileInput): Promise<EmployeeProfile>;
  /** Notifikasi dari pengelola ke karyawan, terbaru dulu. */
  listNotifications(): Promise<EmployeeNotification[]>;
  sendNotification(input: EmployeeNotificationInput): Promise<EmployeeNotification>;
  deleteNotification(id: string): Promise<void>;
  // ---- reservasi dan appointment dengan kalender (migrasi 0105; A143) ----
  listAppointments(range?: { from?: string; to?: string }): Promise<Appointment[]>;
  saveAppointment(input: AppointmentInput): Promise<Appointment>;
  deleteAppointment(id: string): Promise<void>;
  // ---- paket deposit dan riwayat saldo pelanggan (migrasi 0107; A144) ----
  listDepositPackages(): Promise<DepositPackage[]>;
  saveDepositPackage(input: Pick<DepositPackage, 'name' | 'creditAmount' | 'salePrice'> & { id?: string; isActive?: boolean; note?: string }): Promise<DepositPackage>;
  deleteDepositPackage(id: string): Promise<void>;
  buyDepositPackage(input: { customerId: string; packageId: string; outletId?: string; paymentMethod?: string; processedBy?: string }): Promise<DepositSaleRecord>;
  listDepositSales(range?: { from?: string; to?: string }): Promise<DepositSaleRecord[]>;
  listDepositRefunds(range?: { from?: string; to?: string }): Promise<DepositRefundRecord[]>;
  listCustomerDepositBalances(): Promise<CustomerDepositBalance[]>;
  getCustomerDeposit(customerId: string): Promise<CustomerDepositBalance | null>;
  // ---- aset tetap (migrasi 0040); hanya pemilik/admin. Rancangan Claude atas arahan Louis (Majoo tidak bisa dilihat). ----
  listFixedAssets(): Promise<FixedAsset[]>;
  /** Riwayat penyusutan yang sudah dicatat, satu aset atau semua (terbaru dulu). */
  listAssetDepreciations(assetId?: string): Promise<AssetDepreciationEntry[]>;
  /** Catat aset baru (id dibuat klien bila kosong; mengulang id yang sama tidak menggandakan). Dengan payAccountId: jurnal Dr Peralatan, Cr akun bayar. Galat: invalid, forbidden. */
  saveFixedAsset(input: FixedAssetInput): Promise<FixedAsset>;
  /** Susutkan semua aset aktif untuk bulan period (tanggal mana pun di bulan itu; bukan bulan depan). Aman diulang. */
  depreciateFixedAssets(period: string): Promise<DepreciationRunResult>;
  /** Lepas aset (jual/buang): jurnal menghapus harga perolehan dan akumulasi; selisih ke akun laba/rugi. */
  disposeFixedAsset(input: FixedAssetDisposalInput): Promise<FixedAsset>;
  // ---- tagihan rutin dan persetujuan (migrasi 0041); pengelola (pemilik/admin/manajer). Rancangan Claude atas arahan Louis. ----
  listRecurringBills(q?: { includeInactive?: boolean }): Promise<RecurringBill[]>;
  saveRecurringBill(input: RecurringBillInput): Promise<RecurringBill>;
  deleteRecurringBill(id: string): Promise<void>;
  /** Bayar tagihan pada jatuh tempo berikutnya: jurnal Dr akun biaya, Cr akun bayar; jatuh tempo maju satu periode. Hanya pemilik/admin. Galat: invalid, forbidden, not_found. */
  payRecurringBill(billId: string, payAccountId: string, date: string): Promise<RecurringBill>;
  listRecurringBillRuns(billId?: string): Promise<RecurringBillRun[]>;
  listApprovals(q?: { status?: ApprovalStatus }): Promise<ApprovalRequest[]>;
  requestApproval(input: ApprovalInput): Promise<ApprovalRequest>;
  /** Setuju/tolak. Penyetuju bukan pengaju kecuali pemilik; keputusan final. Galat: forbidden, invalid (sudah diputuskan). */
  decideApproval(id: string, approve: boolean, note?: string): Promise<ApprovalRequest>;
  cancelApproval(id: string): Promise<ApprovalRequest>;
  // ---- permintaan barang antar lokasi (migrasi 0042); pengelola. Rancangan Claude atas arahan Louis. ----
  listStockRequests(q?: { status?: StockRequestStatus }): Promise<StockRequest[]>;
  /** Id dibuat klien bila kosong; mengulang id yang sama tidak menggandakan. Galat: invalid, not_found, forbidden. */
  createStockRequest(input: StockRequestInput): Promise<StockRequest>;
  decideStockRequest(id: string, approve: boolean, note?: string): Promise<StockRequest>;
  /** Penuhi permintaan yang disetujui: membuat transfer stok sumber -> peminta (stok sumber berkurang saat itu juga). */
  fulfillStockRequest(id: string): Promise<StockRequest>;
  cancelStockRequest(id: string): Promise<StockRequest>;
  // ---- pemetaan harga beli (migrasi 0043); pengelola. Rancangan Claude atas arahan Louis. ----
  /** Hanya barang yang sudah punya pengaturan; barang lain otomatis memakai mode 'last'. */
  listPurchasePriceMappings(): Promise<PurchasePriceMapping[]>;
  /** mode 'last' menghapus harga manual. Galat: invalid, not_found (barang/satuan), forbidden. */
  setPurchasePriceMapping(input: PurchasePriceInput): Promise<PurchasePriceMapping>;
  /** Harga beli yang disarankan untuk satu barang (manual atau faktur terakhir yang tidak batal). */
  suggestPurchasePrice(productId: string): Promise<PurchasePriceSuggestion>;
  /** Riwayat kasbon (terbaru dulu), semua karyawan atau satu karyawan. Saldo: cashAdvanceBalance dari payroll.ts. */
  listCashAdvances(employeeId?: string): Promise<CashAdvance[]>;
  saveCashAdvance(input: CashAdvanceInput): Promise<CashAdvance>;
  deleteCashAdvance(id: string): Promise<void>;
  listPayroll(month: number, year: number): Promise<PayrollRecord[]>;
  /** Semua gaji tersimpan dalam satu tahun (untuk kuota absen tahunan lewat pastAbsencesInYear). */
  listPayrollYear(year: number): Promise<PayrollRecord[]>;
  /** Simpan seluruh gaji satu periode secara atomik. lock = kunci (PAID) dan catat potongan kasbon. Galat: order_locked bila periode sudah dikunci. */
  savePayrollPeriod(month: number, year: number, rows: PayrollRecordInput[], lock: boolean): Promise<void>;
  /** Buka kunci periode (khusus pemilik/admin); mengembalikan jumlah catatan yang dibuka. */
  unlockPayroll(month: number, year: number): Promise<number>;
  /** Semua karyawan outlet ini, termasuk nonaktif. Untuk layar pengelolaan. */
  listManagedEmployees(): Promise<ManagedEmployee[]>;
  /** Tambah atau ubah karyawan (kasir atau manajer). Peran pemilik tidak diatur dari sini. */
  saveEmployee(input: EmployeeInput): Promise<ManagedEmployee>;
  /** Tautkan karyawan ke peran kustom (roleId dari listRoles) atau lepas tautan dengan null. Hanya pemilik/manajer. Galat: not_found (karyawan atau peran). */
  setEmployeeRoleId(employeeId: string, roleId: string | null): Promise<ManagedEmployee>;
  /** Buka kunci akun karyawan yang terkunci setelah salah PIN beruntun (5x). Hanya pemilik/manajer. */
  unlockEmployeePin(employeeId: string): Promise<void>;
  listPaymentMethods(): Promise<PaymentMethod[]>;

  currentShift(): Promise<Shift | null>;
  openShift(input: { id: string; cashierId: string; openingCash: number }): Promise<Shift>;
  closeShift(input: { shiftId: string; counted: number; closedBy: string }): Promise<ShiftReport>;
  /** Ringkasan shift tanpa menutupnya: penerimaan per metode, kas, produk terjual. Bisa dipanggil berulang. */
  shiftSummary(shiftId: string): Promise<ShiftReport>;
  /** Catat kas masuk/keluar di laci pada shift yang terbuka. Jumlah > 0 dan alasan wajib; batas kas keluar harian dijaga server. */
  addCashMovement(input: { id: string; shiftId: string; kind: 'in' | 'out'; amount: number; reason: string; employeeId?: string; /** foto bukti kas (JPG/PNG/WebP, maks 1 MB); wajib bila outlet mengaktifkannya */ photo?: ProductPhotoInput }): Promise<CashMovement>;
  listCashMovements(shiftId: string): Promise<CashMovement[]>;
  /** Semua shift outlet ini yang dibuka pada rentang (paling banyak 100, terbaru dulu), lengkap dengan laporannya. Untuk dashboard. */
  listShiftReports(range: SalesRange): Promise<ShiftReportRow[]>;

  /** setara op order.upsert: simpan pesanan (status open), menghitung ulang angka dengan computeOrder */
  saveOrder(draft: OrderDraft, cashierId: string): Promise<Order>;
  /** setara op payment.add. Order jadi paid bila lunas. */
  addPayment(orderId: string, payment: PaymentInput): Promise<Order>;
  /** Refund sebagian atau penuh per item untuk pesanan lunas. Idempoten menurut `id`. Pemberi izin (manajer/pemilik) sudah diverifikasi PIN-nya oleh layar. */
  refundOrder(input: RefundInput): Promise<Refund>;
  listRefunds(orderId: string): Promise<Refund[]>;
  /** Semua refund dalam rentang tanggal (untuk laporan penjualan bersih dan kontrol). */
  listRefundsBetween(range: SalesRange): Promise<Refund[]>;
  /** Baris pesanan yang harganya diubah kasir (pesanan dibuka dalam rentang), terbaru dulu. Pesanan batal ikut dengan statusnya. */
  listPriceChanges(range: SalesRange): Promise<PriceChange[]>;
  /** authMethod: 'pin' (bawaan) atau 'code' bila pemberi izin memakai kode otorisasi; dicatat di riwayat void. */
  voidUnpaidOrder(orderId: string, reason: string, authorizedBy: string, authMethod?: 'pin' | 'code'): Promise<Order>;
  getOrder(id: string): Promise<Order | null>;
  /** `by: 'closed'` memfilter dengan tanggal tutup (untuk laporan); `all` mengambil semua, tanpa batas 200. */
  listOrders(q?: { status?: Order['status']; customerId?: string; from?: string; to?: string; limit?: number; by?: 'opened' | 'closed'; all?: boolean }): Promise<Order[]>;
  nextOrderNumber(): Promise<string>;

  salesSummary(range: SalesRange): Promise<SalesSummary>;
  // ---------- dapur ----------
  /** Papan dapur outlet ini: tiket per pesanan yang baris-barisnya sudah dikirim. `servedMinutes` menambah yang baru disajikan. */
  kitchenBoard(servedMinutes?: number): Promise<KitchenTicket[]>;
  /**
   * Teruskan baris pesanan yang belum terkirim ke stasiun masing-masing (idempoten). Hanya baris yang produknya punya stasiun aktif.
   * Mengembalikan baris yang BARU diteruskan supaya kasir bisa mencetak tiketnya. Pesanan harus sudah tersimpan di server.
   */
  kitchenSend(orderId: string): Promise<{ sent: number; lines: SentLine[] }>;
  // ---------- stasiun cetak (Dapur, Bar, Label) ----------
  /** Stasiun outlet ini (termasuk yang nonaktif), urut. Kosong bila belum ada atau database belum menerima migrasi 0029. */
  listPrintStations(): Promise<PrintStation[]>;
  savePrintStation(input: PrintStationInput): Promise<PrintStation>;
  /** Hapus stasiun; produk yang menunjuk ke stasiun ini kembali tanpa stasiun. */
  removePrintStation(id: string): Promise<void>;
  // ---------- catatan siap pakai (kategori catatan) ----------
  /** Catatan siap pakai outlet ini (termasuk yang nonaktif). Kosong bila belum ada atau database belum menerima migrasi 0030. */
  listNotePresets(): Promise<NotePreset[]>;
  /** Buat (tanpa id) atau ubah (dengan id). Kategori + isi yang sama (tanpa membedakan huruf besar/kecil) ditolak. */
  saveNotePreset(input: NotePresetInput): Promise<NotePreset>;
  removeNotePreset(id: string): Promise<void>;
  /** Petakan produk ke stasiun (atau lepas dengan null): per daftar produk dan/atau semua produk satu kategori. Varian ikut induknya. */
  assignProductsToStation(input: { stationId: string | null; productIds?: string[]; categoryId?: string }): Promise<{ changed: number }>;
  kitchenSetStatus(itemIds: string[], status: KitchenStatus): Promise<void>;

  // ---------- kode otorisasi ----------
  /** Dashboard: terbitkan kode sekali pakai untuk outlet ini (pemilik/admin/manajer). Teks kode hanya dikembalikan di sini. */
  issueAuthCode(input: { permission: AuthCodePermission; ttlMinutes: number; note?: string }): Promise<IssuedAuthCode>;
  /** Dashboard: riwayat kode outlet ini, terbaru dulu (tanpa teks kode). */
  listAuthCodes(): Promise<AuthCodeRow[]>;
  /** Dashboard: batalkan kode yang belum dipakai. Mengembalikan false bila sudah dipakai atau dibatalkan. */
  revokeAuthCode(id: string): Promise<boolean>;
  /** Kasir (perangkat): tukar kode dengan identitas penerbit; null bila salah, kedaluwarsa, sudah dipakai, atau perangkat dikunci karena terlalu banyak salah. Hanya online. */
  useAuthCode(code: string, permission: AuthCodePermission, orderId?: string): Promise<string | null>;

  // ---------- log aktivitas ----------
  /** Dashboard (pemilik/admin/manajer): perubahan pengaturan dan kejadian sistem, terbaru dulu. Bawaan 30 hari terakhir, paling banyak 200. */
  listActivity(q?: ActivityQuery): Promise<ActivityRow[]>;

  // ---------- resep dan HPP ----------
  /** Bahan yang bisa dipakai di resep, dengan satuan, konversi, dan biaya per satuan dasar (biaya rata-rata stok, atau harga beli bila stok belum dicatat). */
  listRecipeIngredients(): Promise<RecipeIngredient[]>;
  /** Semua produk jual (termasuk yang belum punya resep) dengan baris resepnya. */
  listRecipes(): Promise<RecipeProduct[]>;
  /** Ganti seluruh resep satu produk secara atomik (pemilik/admin/manajer). Mengembalikan jumlah baris tersimpan. */
  saveRecipe(productId: string, lines: RecipeLine[]): Promise<number>;
  /** Jadwal perubahan resep (terbaru dulu): menunggu, sudah berlaku, dibatalkan, atau gagal. Pengelola saja. */
  listRecipeSchedules(): Promise<RecipeSchedule[]>;
  /** Jadwalkan resep baru satu produk pada waktu di masa depan; resep lama berlaku sampai saat itu. Penerapan dilakukan penjadwal server tiap menit. */
  saveRecipeSchedule(input: RecipeScheduleInput): Promise<string>;
  /** Batalkan jadwal yang masih menunggu. Mengembalikan false bila tidak ada yang dibatalkan. */
  cancelRecipeSchedule(id: string): Promise<boolean>;

  // ---------- satuan ganda ----------
  /** Satuan satu barang (dasar dulu), beserta penanda sudah dipakai. */
  listProductUnits(productId: string): Promise<ProductUnitRow[]>;
  /** Tambah atau ubah satuan lain suatu barang (pemilik/admin/manajer). Nama satuan baru dibuat otomatis. */
  saveProductUnit(input: ProductUnitInput): Promise<void>;
  /** Arsipkan satuan lain yang belum dipakai. Mengembalikan false bila tidak ada. */
  removeProductUnit(productId: string, unitId: string): Promise<boolean>;

  // ---------- transfer stok ----------
  /** Lokasi stok aktif (outlet dan gudang) yang boleh dikelola. */
  listStockLocations(): Promise<StockLocation[]>;
  /** Transfer terbaru dulu. */
  listStockTransfers(): Promise<StockTransfer[]>;
  /** Kirim: stok keluar dari lokasi asal sekarang, status dalam perjalanan. Id yang sama dikirim ulang tidak menggandakan. */
  createStockTransfer(input: StockTransferInput): Promise<{ number: string }>;
  /** Terima: stok masuk ke lokasi tujuan dengan biaya rata-rata saat dikirim. */
  receiveStockTransfer(id: string): Promise<void>;
  /** Batalkan selama masih dalam perjalanan: stok kembali ke lokasi asal. */
  cancelStockTransfer(id: string): Promise<void>;

  // ---------- laporan promo ----------
  /** Potongan yang tercatat pada pesanan lunas yang ditutup dalam rentang [from, to). Hanya baca. */
  listDiscountUses(range: { from: string; to: string }): Promise<DiscountUse[]>;

  // ---------- grup pelanggan, harga grosir & jadwal harga ----------
  listCustomerGroups(): Promise<CustomerGroup[]>;
  /** Tayang atau tidak sebagai pilihan tipe pelanggan di POS (grup Normal tidak bisa disembunyikan). Pengelola. */
  setCustomerGroupPosVisibility(id: string, show: boolean): Promise<void>;
  /** Harga PS khusus per tipe pelanggan (tarif per jam konsol dan harga paket); yang tidak ada = ikut harga Normal. */
  listPsGroupPrices(): Promise<PsGroupPrices>;
  /** Ganti semua harga PS satu grup (bukan Normal). Nilai null dilewati. Pengelola. */
  savePsGroupPrices(groupId: string, input: { rates: { tableId: string; ratePerHour: number | null }[]; packages: { packageId: string; price: number | null }[] }): Promise<void>;
  saveCustomerGroup(group: { id?: string; name: string; description?: string }): Promise<CustomerGroup>;
  deleteCustomerGroup(id: string): Promise<void>;
  listCustomerGroupMembers(groupId?: string): Promise<CustomerGroupMember[]>;
  setCustomerGroup(customerId: string, groupId: string | null): Promise<void>;

  listTieredPrices(groupId?: string): Promise<GroupProductTieredPricing[]>;
  saveTieredPrices(input: { id?: string; groupId: string; productId: string; tiers: TieredPriceRule[] }): Promise<GroupProductTieredPricing>;
  deleteTieredPrices(target: string | { id?: string; groupId: string; productId: string }): Promise<void>;

  listPriceSchedules(): Promise<PriceSchedule[]>;
  savePriceSchedule(schedule: { id?: string; productId: string; newPrice: number; startAt: string; endAt?: string | null; note?: string }): Promise<PriceSchedule>;
  deletePriceSchedule(id: string): Promise<void>;

  // ---------- deposit pelanggan (saldo & riwayat mutasi; A124) ----------
  /** Saldo deposit pelanggan aktif, total beli, pakai, dan refund. */
  getCustomerDeposit(customerId: string): Promise<CustomerDepositBalance | null>;
  /** Saldo deposit seluruh pelanggan yang memiliki riwayat deposit. */
  listCustomerDepositBalances(): Promise<CustomerDepositBalance[]>;
  /** Riwayat mutasi deposit pelanggan (pembelian paket, pemakaian di kasir, refund), terbaru dulu. */
  listCustomerDepositEntries(customerId: string): Promise<CustomerDepositEntry[]>;

  // ---------- faktur penjualan B2B (A129) ----------
  /** Semua faktur penjualan (terbaru dulu) beserta baris dan pembayarannya; pengelola saja. */
  listSalesInvoices(): Promise<SalesInvoice[]>;
  /** Buat faktur (idempoten menurut id). Uang muka dicatat sebagai pembayaran pertama; jurnal piutang, penjualan, pajak dibukukan. */
  createSalesInvoice(input: SalesInvoiceInput): Promise<SalesInvoice>;
  /** Jadikan invoice dari kasir (migrasi 0147): semua anggota boleh, hanya untuk pesanan terbuka berpelanggan, total harus sama dengan pesanan. Mengembalikan nomor faktur. */
  createOrderInvoice(orderId: string, input: SalesInvoiceInput): Promise<{ number: string }>;
  /** Terima pembayaran faktur (sebagian atau lunas). Idempoten menurut id pembayaran. */
  paySalesInvoice(input: SalesInvoicePayInput): Promise<SalesInvoice>;

  // ---------- perbandingan antar outlet (A131) ----------
  /** Penjualan, transaksi, produk terlaris, dan margin tiap outlet aktif pada rentang yang sama (from/to ISO UTC, to tidak termasuk). Pengelola saja. */
  outletComparison(range: SalesRange): Promise<OutletComparisonRow[]>;

  // ---------- laporan QRIS/gateway (A133) ----------
  /** Transaksi gateway yang dibuat pada rentang (from/to ISO UTC), terbaru dulu, paling banyak 1000. Hanya membaca; pengelola saja. */
  listGatewayTransactions(range: SalesRange): Promise<GatewayTransaction[]>;

  // ---------- akun perantara metode bayar (A134) ----------
  /** Tiap metode bayar beserta akun yang di-debit saat pembayaran diterima. */
  listPaymentMethodAccounts(): Promise<PaymentMethodAccount[]>;
  /** Ganti akun metode tunai/non-tunai/gateway (pemilik dan admin). Berlaku untuk pembayaran baru. */
  setPaymentMethodAccount(methodId: string, accountId: string): Promise<void>;

  // ---------- dokumen penjualan berantai (A130) ----------
  /** Penawaran, pesanan, pengiriman, atau penerimaan (semua bila type kosong), terbaru dulu, beserta baris. Pengelola saja. */
  listSalesDocuments(type?: SalesDocType): Promise<SalesDocument[]>;
  /** Buat dokumen (idempoten menurut id). Dengan parentId: turunan dari dokumen sebelumnya, baris disalin, induk menjadi "sudah dilanjutkan". */
  createSalesDocument(input: SalesDocumentInput): Promise<SalesDocument>;
  /** Batalkan dokumen yang masih terbuka. */
  cancelSalesDocument(id: string): Promise<void>;
  /** Hubungkan pesanan atau penerimaan ke faktur penjualan yang sudah dibuat; dokumen menjadi "sudah dilanjutkan". */
  linkSalesDocumentInvoice(docId: string, invoiceId: string): Promise<void>;

  // ---------- kampanye CRM tanpa kirim pesan (A132) ----------
  /** Semua kampanye, terbaru dulu, dengan jumlah penerima dan yang sudah dihubungi. Pengelola saja. */
  listCampaigns(): Promise<Campaign[]>;
  /** Penerima yang dibekukan saat kampanye diluncurkan. */
  listCampaignRecipients(id: string): Promise<CampaignRecipient[]>;
  /** Simpan kampanye draf (idempoten menurut id; yang sudah berjalan tidak bisa diubah). */
  saveCampaign(input: CampaignInput): Promise<void>;
  /** Luncurkan: kampanye menjadi berjalan dan penerima dibekukan dari customerIds. Tidak mengirim pesan apa pun. */
  launchCampaign(id: string, customerIds: string[]): Promise<void>;
  /** Tandai pelanggan sudah atau belum dihubungi (kampanye berjalan). */
  markCampaignContact(id: string, customerId: string, contacted: boolean): Promise<void>;
  endCampaign(id: string): Promise<void>;
  /** Hapus kampanye draf. */
  deleteCampaign(id: string): Promise<void>;

  // ---------- harga kanal ojek online dan harga berdasarkan waktu (A135) ----------
  /** Semua harga per kanal ojek online. Kasir belum memakainya. */
  listChannelPrices(): Promise<ChannelPrice[]>;
  saveChannelPrice(productId: string, channel: Channel, price: number): Promise<void>;
  deleteChannelPrice(productId: string, channel: Channel): Promise<void>;
  /** Aturan harga menurut hari dan jam. Kasir belum memakainya. */
  listTimePrices(): Promise<TimePrice[]>;
  /** Simpan aturan (id sama = ubah). Aturan aktif untuk produk dan hari yang sama tidak boleh beririsan jamnya. */
  saveTimePrice(input: TimePriceInput): Promise<void>;
  deleteTimePrice(id: string): Promise<void>;

  // ---------- produksi stok (A137) ----------
  /** Acuan produksi (bahan -> barang jadi), urut nama. Pengelola saja. */
  listProductionTemplates(): Promise<ProductionTemplate[]>;
  /** Simpan acuan (id sama = ubah). Barang jadi dan bahan harus barang yang stoknya dilacak. */
  saveProductionTemplate(input: ProductionTemplateInput): Promise<void>;
  /** Hapus acuan yang belum pernah dipakai; yang sudah dipakai cukup dinonaktifkan. */
  deleteProductionTemplate(id: string): Promise<void>;
  /** Riwayat perintah produksi, terbaru dulu. */
  listProductionRuns(): Promise<ProductionRun[]>;
  /** Jalankan produksi sebanyak batches kali acuan (idempoten menurut id): bahan berkurang, barang jadi bertambah dengan harga perolehan dari biaya bahan. */
  runProduction(input: ProductionRunInput): Promise<ProductionRun>;
  // ---------- rekonsiliasi penerimaan non-tunai & gateway (A128) ----------
  /** Daftar riwayat rekonsiliasi non-tunai per shift dan metode bayar. */
  listNonCashReconciliations(filter?: {
    shiftId?: string;
    from?: string;
    to?: string;
    status?: 'all' | 'unreconciled' | 'reconciled';
  }): Promise<NonCashReconciliationRecord[]>;
  /** Simpan rekonsiliasi non-tunai, catat nominal bank, potongan fee gateway, dan selisih ke jurnal. */
  saveNonCashReconciliation(input: SaveReconciliationInput): Promise<NonCashReconciliationRecord>;

  // ---------- kertas dan isi label barcode (A149) ----------
  /** Kertas label yang tersimpan (tanpa kertas bawaan, yang ada di aplikasi). Semua anggota boleh membaca; pengaturan hanya dari backoffice. */
  listLabelPapers(): Promise<LabelPaper[]>;
  /** Simpan kertas beserta isi label (id sama = ubah). Pengelola saja. */
  saveLabelPaper(input: LabelPaperInput): Promise<void>;
  deleteLabelPaper(id: string): Promise<void>;
  // ---------- hadiah produk loyalti ----------
  listLoyaltyProductRewards(activeOnly?: boolean): Promise<LoyaltyProductReward[]>;
  saveLoyaltyProductReward(reward: { id?: string; productId: string; pointsCost: number; isActive?: boolean }): Promise<LoyaltyProductReward>;
  deleteLoyaltyProductReward(id: string): Promise<void>;

  // ---------- metode pembayaran & pengaturan MDR ----------
  /** Ambil seluruh konfigurasi metode pembayaran (bawaan + kustom beserta penyesuaian nama/MDR/status/rekening) yang tersimpan di server. */
  listPaymentMethodConfigs(): Promise<PaymentMethodConfig[]>;
  /** Simpan atau perbarui konfigurasi metode pembayaran (bawaan maupun kustom). */
  savePaymentMethodConfig(input: {
    id?: string;
    code: string;
    name: string;
    channel: PaymentChannelKind;
    isActive: boolean;
    feePct: number;
    feeFixed: number;
    accountName?: string;
    accountNumber?: string;
    settlementNote?: string;
  }): Promise<PaymentMethodConfig>;
  /** Hapus metode pembayaran kustom (metode bawaan ditolak). */
  deletePaymentMethodConfig(id: string): Promise<void>;
  /** Toggle cepat aktif/nonaktif metode pembayaran. */
  togglePaymentMethodActive(id: string, isActive: boolean): Promise<void>;
}

