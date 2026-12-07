const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log('Cleaning existing records and seeding 20 sample vehicles...');

  await prisma.assignment.deleteMany();
  await prisma.expense.deleteMany();
  await prisma.approval.deleteMany();
  await prisma.accident.deleteMany();
  await prisma.monthlyKm.deleteMany();
  await prisma.vehicle.deleteMany();
  await prisma.user.deleteMany();

  // Sample Users (Tam Yetkili & Araç Yöneticisi / Birim Amiri)
  await prisma.user.createMany({
    data: [
      { email: 'admin@guraks.com', password: 'demo', name: 'Güraks Tam Yetkili (Örnek)', role: 'admin' },
      { email: 'servetcan@guraks.com', password: 'demo', name: 'Servetcan Küçüksolak (Örnek Birim Amiri)', role: 'manager' },
      { email: 'beyza@guraks.com', password: 'demo', name: 'Beyza Yıldırım (Örnek Birim Amiri)', role: 'manager' },
      { email: 'mehmet@guraks.com', password: 'demo', name: 'Mehmet Kaya (Örnek Birim Amiri)', role: 'manager' },
    ],
  });

  const sampleVehicles = [
    {
      plate: '34 GRK 01', brand: 'Renault Megane 1.5 dCi', model: 'Megane', year: 2024,
      chassis: 'VF1RFB00123450001', engine: 'K9K-882101', color: 'Beyaz', city: '34',
      gear: 'Otomatik', ownership: 'Özmal (Güraks)', rentalCompany: null,
      insuranceDate: '2027-06-15', inspectionDate: '2026-12-11', nextMaintenanceKm: 60000,
      tireType: 'Kışlık', status: 'Zimmetli', currentKm: 48200, fuelType: 'Dizel',
      manager: 'Servetcan Küçüksolak', assignedPersonnel: 'Ahmet Yılmaz (Örnek)', isDemo: true,
    },
    {
      plate: '34 GRK 02', brand: 'Ford Tourneo Courier', model: 'Courier', year: 2023,
      chassis: 'WF0CXXGAK12345002', engine: 'ZTDA-441202', color: 'Gri', city: '34',
      gear: 'Manuel', ownership: 'Özmal (Güraks)', rentalCompany: null,
      insuranceDate: '2026-12-10', inspectionDate: '2027-05-20', nextMaintenanceKm: 75000,
      tireType: 'Kışlık', status: 'Zimmetli', currentKm: 63400, fuelType: 'Dizel',
      manager: 'Servetcan Küçüksolak', assignedPersonnel: 'Murat Demir (Örnek)', isDemo: true,
    },
    {
      plate: '34 GRK 03', brand: 'Fiat Egea Cross 1.6', model: 'Egea Cross', year: 2023,
      chassis: 'ZFA35600001234503', engine: '55280444-03', color: 'Füme', city: '34',
      gear: 'Otomatik', ownership: 'Kiralık (Dış Firma)', rentalCompany: 'Hedef Filo',
      insuranceDate: '2027-04-12', inspectionDate: '2027-08-18', nextMaintenanceKm: 90000,
      tireType: '4 Mevsim', status: 'Zimmetli', currentKm: 89450, fuelType: 'Dizel',
      manager: 'Beyza Yıldırım', assignedPersonnel: 'Emre Karaca (Örnek)', isDemo: true,
    },
    {
      plate: '34 GRK 04', brand: 'Volkswagen Passat 1.5 TSI', model: 'Passat', year: 2025,
      chassis: 'WVWZZZ3CZ12345004', engine: 'DPCA-99104', color: 'Siyah', city: '34',
      gear: 'Otomatik', ownership: 'Özmal (Güraks)', rentalCompany: null,
      insuranceDate: '2027-09-01', inspectionDate: '2028-02-14', nextMaintenanceKm: 30000,
      tireType: 'Kışlık', status: 'Zimmetli', currentKm: 18500, fuelType: 'Benzin',
      manager: 'Beyza Yıldırım', assignedPersonnel: 'Selin Arslan (Örnek)', isDemo: true,
    },
    {
      plate: '61 GRK 05', brand: 'Toyota Corolla Hybrid', model: 'Corolla', year: 2024,
      chassis: 'NMTBZ3BE00R123505', engine: '2ZR-774105', color: 'Beyaz', city: '61',
      gear: 'Otomatik', ownership: 'Kiralık (Dış Firma)', rentalCompany: 'Avis Filo',
      insuranceDate: '2027-03-22', inspectionDate: '2026-12-16', nextMaintenanceKm: 45000,
      tireType: 'Kışlık', status: 'Zimmetli', currentKm: 39100, fuelType: 'Hibrit',
      manager: 'Mehmet Kaya', assignedPersonnel: 'Hakan Aydın (Örnek)', isDemo: true,
    },
    {
      plate: '61 GRK 06', brand: 'Ford Transit Custom', model: 'Transit', year: 2022,
      chassis: 'WF0YXXTTGY1234506', engine: 'YLFS-55106', color: 'Beyaz', city: '61',
      gear: 'Manuel', ownership: 'Özmal (Güraks)', rentalCompany: null,
      insuranceDate: '2027-07-10', inspectionDate: '2027-03-05', nextMaintenanceKm: 120000,
      tireType: 'Kışlık', status: 'Zimmetli', currentKm: 119300, fuelType: 'Dizel',
      manager: 'Mehmet Kaya', assignedPersonnel: 'Kemal Öztürk (Örnek)', isDemo: true,
    },
    {
      plate: '61 GRK 07', brand: 'Dacia Duster 4x4', model: 'Duster', year: 2023,
      chassis: 'UU1HSDJ1234567007', engine: 'K9K-332107', color: 'Haki', city: '61',
      gear: 'Manuel', ownership: 'Özmal (Güraks)', rentalCompany: null,
      insuranceDate: '2027-05-11', inspectionDate: '2027-06-30', nextMaintenanceKm: 80000,
      tireType: 'Kışlık', status: 'Boşta', currentKm: 67800, fuelType: 'Dizel',
      manager: 'Mehmet Kaya', assignedPersonnel: null, isDemo: true,
    },
    {
      plate: '52 GRK 08', brand: 'Renault Clio 1.0 TCe', model: 'Clio', year: 2024,
      chassis: 'VF1RJA00123450008', engine: 'H4D-11208', color: 'Kırmızı', city: '52',
      gear: 'Otomatik', ownership: 'Kiralık (Dış Firma)', rentalCompany: 'Garenta Pro',
      insuranceDate: '2027-08-19', inspectionDate: '2027-10-01', nextMaintenanceKm: 40000,
      tireType: '4 Mevsim', status: 'Zimmetli', currentKm: 28900, fuelType: 'Benzin',
      manager: 'Ayşe Çelik', assignedPersonnel: 'Zeynep Koç (Örnek)', isDemo: true,
    },
    {
      plate: '52 GRK 09', brand: 'Fiat Doblo Cargo', model: 'Doblo', year: 2021,
      chassis: 'ZFA26300001234509', engine: '263A8000-09', color: 'Beyaz', city: '52',
      gear: 'Manuel', ownership: 'Özmal (Güraks)', rentalCompany: null,
      insuranceDate: '2027-02-28', inspectionDate: '2026-12-23', nextMaintenanceKm: 135000,
      tireType: 'Kışlık', status: 'Serviste', currentKm: 128400, fuelType: 'Dizel',
      manager: 'Ayşe Çelik', assignedPersonnel: null, isDemo: true,
    },
    {
      plate: '52 GRK 10', brand: 'Opel Corsa 1.2', model: 'Corsa', year: 2024,
      chassis: 'VXKUPHNKK12345010', engine: 'EB2-66110', color: 'Mavi', city: '52',
      gear: 'Otomatik', ownership: 'Kiralık (Dış Firma)', rentalCompany: 'LeasePlan',
      insuranceDate: '2027-10-05', inspectionDate: '2027-11-12', nextMaintenanceKm: 30000,
      tireType: 'Yazlık', status: 'Boşta', currentKm: 19400, fuelType: 'Benzin',
      manager: 'Ayşe Çelik', assignedPersonnel: null, isDemo: true,
    },
    {
      plate: '34 GRK 11', brand: 'Peugeot 3008 1.5 BlueHDi', model: '3008', year: 2024,
      chassis: 'VF3MCYHZR12345011', engine: 'DV5-77211', color: 'Lacivert', city: '34',
      gear: 'Otomatik', ownership: 'Özmal (Güraks)', rentalCompany: null,
      insuranceDate: '2027-07-21', inspectionDate: '2027-09-09', nextMaintenanceKm: 60000,
      tireType: 'Kışlık', status: 'Zimmetli', currentKm: 59400, fuelType: 'Dizel',
      manager: 'Servetcan Küçüksolak', assignedPersonnel: 'Caner Güler (Örnek)', isDemo: true,
    },
    {
      plate: '53 GRK 12', brand: 'Toyota Hilux 2.4 4x4', model: 'Hilux', year: 2023,
      chassis: 'AHTBB3CD001234512', engine: '2GD-88212', color: 'Gri', city: '53',
      gear: 'Otomatik', ownership: 'Özmal (Güraks)', rentalCompany: null,
      insuranceDate: '2026-12-19', inspectionDate: '2027-04-22', nextMaintenanceKm: 75000,
      tireType: 'Kışlık', status: 'Zimmetli', currentKm: 61200, fuelType: 'Dizel',
      manager: 'Burak Şahin', assignedPersonnel: 'Yusuf Aksoy (Örnek)', isDemo: true,
    },
    {
      plate: '53 GRK 13', brand: 'Fiat Fiorino Combi', model: 'Fiorino', year: 2022,
      chassis: 'ZFA22500001234513', engine: '330A1000-13', color: 'Beyaz', city: '53',
      gear: 'Manuel', ownership: 'Özmal (Güraks)', rentalCompany: null,
      insuranceDate: '2027-05-03', inspectionDate: '2027-07-18', nextMaintenanceKm: 105000,
      tireType: 'Kışlık', status: 'Boşta', currentKm: 94100, fuelType: 'Dizel',
      manager: 'Burak Şahin', assignedPersonnel: null, isDemo: true,
    },
    {
      plate: '08 GRK 14', brand: 'Hyundai Tucson 1.6 T-GDI', model: 'Tucson', year: 2024,
      chassis: 'TMAJC81BA12345014', engine: 'G4FP-44214', color: 'Siyah', city: '08',
      gear: 'Otomatik', ownership: 'Kiralık (Dış Firma)', rentalCompany: 'Avis Filo',
      insuranceDate: '2027-06-30', inspectionDate: null, nextMaintenanceKm: 45000,
      tireType: 'Kışlık', status: 'Zimmetli', currentKm: 32500, fuelType: 'Hibrit',
      manager: 'Burak Şahin', assignedPersonnel: 'Onur Çetin (Örnek)', isDemo: true,
    },
    {
      plate: '34 GRK 15', brand: 'Skoda Octavia 1.5 e-TEC', model: 'Octavia', year: 2024,
      chassis: 'TMBAR7NX12345015', engine: 'DXDB-55215', color: 'Gümüş', city: '34',
      gear: 'Otomatik', ownership: 'Kiralık (Dış Firma)', rentalCompany: 'Hedef Filo',
      insuranceDate: '2026-12-27', inspectionDate: '2027-08-02', nextMaintenanceKm: 45000,
      tireType: '4 Mevsim', status: 'Zimmetli', currentKm: 34800, fuelType: 'Hibrit',
      manager: 'Beyza Yıldırım', assignedPersonnel: 'Deniz Kurt (Örnek)', isDemo: true,
    },
    {
      plate: '34 GRK 16', brand: 'Renault Austral E-Tech', model: 'Austral', year: 2025,
      chassis: 'VF1RHN00123450016', engine: 'HR12-99216', color: 'İnci Beyaz', city: '34',
      gear: 'Otomatik', ownership: 'Özmal (Güraks)', rentalCompany: null,
      insuranceDate: '2027-11-01', inspectionDate: '2028-04-10', nextMaintenanceKm: 30000,
      tireType: 'Yazlık', status: 'Boşta', currentKm: 12100, fuelType: 'Elektrik',
      manager: 'Beyza Yıldırım', assignedPersonnel: null, isDemo: true,
    },
    {
      plate: '34 GRK 17', brand: 'Volkswagen Caddy Cargo', model: 'Caddy', year: 2023,
      chassis: 'WV1ZZZSKZ12345017', engine: 'DTRD-11217', color: 'Beyaz', city: '34',
      gear: 'Manuel', ownership: 'Özmal (Güraks)', rentalCompany: null,
      insuranceDate: '2027-04-18', inspectionDate: '2027-06-25', nextMaintenanceKm: 90000,
      tireType: 'Kışlık', status: 'Serviste', currentKm: 76300, fuelType: 'Dizel',
      manager: 'Servetcan Küçüksolak', assignedPersonnel: null, isDemo: true,
    },
    {
      plate: '28 GRK 18', brand: 'Ford Focus 1.5 EcoBlue', model: 'Focus', year: 2023,
      chassis: 'WF0NXXGCHN1234518', engine: 'ZTDB-22218', color: 'Lacivert', city: '28',
      gear: 'Otomatik', ownership: 'Kiralık (Dış Firma)', rentalCompany: 'Garenta Pro',
      insuranceDate: null, inspectionDate: '2027-09-14', nextMaintenanceKm: 60000,
      tireType: '4 Mevsim', status: 'Zimmetli', currentKm: 44600, fuelType: 'Dizel',
      manager: 'Ayşe Çelik', assignedPersonnel: 'Tarık Eren (Örnek)', isDemo: true,
    },
    {
      plate: '61 GRK 19', brand: 'Mercedes-Benz Vito Tourer', model: 'Vito', year: 2024,
      chassis: 'W1V44770312345019', engine: 'OM654-33219', color: 'Siyah', city: '61',
      gear: 'Otomatik', ownership: 'Özmal (Güraks)', rentalCompany: null,
      insuranceDate: null, inspectionDate: null, nextMaintenanceKm: 45000,
      tireType: 'Kışlık', status: 'Boşta', currentKm: 29700, fuelType: 'Dizel',
      manager: 'Mehmet Kaya', assignedPersonnel: null, isDemo: true,
    },
    {
      plate: '34 GRK 20', brand: 'Renault Megane E-Tech', model: 'Megane E-Tech', year: 2025,
      chassis: 'VF1RCB00123450020', engine: 'EV60-88220', color: 'Buzul Gri', city: '34',
      gear: 'Otomatik', ownership: 'Özmal (Güraks)', rentalCompany: null,
      insuranceDate: '2027-10-20', inspectionDate: '2028-05-15', nextMaintenanceKm: 30000,
      tireType: 'Yazlık', status: 'Boşta', currentKm: 9850, fuelType: 'Elektrik',
      manager: 'Servetcan Küçüksolak', assignedPersonnel: null, isDemo: true,
    },
  ];

  const createdVehicles = [];
  for (const v of sampleVehicles) {
    const created = await prisma.vehicle.create({ data: v });
    createdVehicles.push(created);
  }

  const byPlate = Object.fromEntries(createdVehicles.map(v => [v.plate, v]));

  // Active Assignments for the 12 Zimmetli vehicles
  const activeAssignments = [
    { plate: '34 GRK 01', personnel: 'Ahmet Yılmaz (Örnek)', deliverer: 'Servetcan Küçüksolak (Birim Amiri)', startDate: '2026-09-12', startKm: 44100, fuelLevel: 'Full', ext: 'Sağ ön tampon altı hafif sürtme (Örnek)', int: 'İç döşeme temiz', eq: 'Stepne, kriko ve yangın tüpü tam' },
    { plate: '34 GRK 02', personnel: 'Murat Demir (Örnek)', deliverer: 'Servetcan Küçüksolak (Birim Amiri)', startDate: '2026-08-05', startKm: 58200, fuelLevel: '3/4', ext: 'Dış gövde hatasız', int: 'Paspaslar yeni', eq: 'Trafik seti ve stepne tam' },
    { plate: '34 GRK 03', personnel: 'Emre Karaca (Örnek)', deliverer: 'Beyza Yıldırım (Birim Amiri)', startDate: '2026-07-19', startKm: 83900, fuelLevel: 'Yarım (1/2)', ext: 'Sol arka kapıda ince çizik (Örnek)', int: 'Sorunsuz', eq: 'Tam' },
    { plate: '34 GRK 04', personnel: 'Selin Arslan (Örnek)', deliverer: 'Beyza Yıldırım (Birim Amiri)', startDate: '2026-10-02', startKm: 15100, fuelLevel: 'Full', ext: 'Sıfır ayarında hatasız', int: 'Temiz', eq: 'İlk yardım ve yangın tüpü tam' },
    { plate: '61 GRK 05', personnel: 'Hakan Aydın (Örnek)', deliverer: 'Mehmet Kaya (Birim Amiri)', startDate: '2026-09-25', startKm: 35600, fuelLevel: '3/4', ext: 'Ön cam taş izi yok, gövde temiz', int: 'Sorunsuz', eq: 'Tam' },
    { plate: '61 GRK 06', personnel: 'Kemal Öztürk (Örnek)', deliverer: 'Mehmet Kaya (Birim Amiri)', startDate: '2026-06-14', startKm: 112400, fuelLevel: 'Yarım (1/2)', ext: 'Arka bagaj kapağında küçük göçük (Örnek)', int: 'Yük alanı temiz', eq: 'Stepne + kriko + takoz tam' },
    { plate: '52 GRK 08', personnel: 'Zeynep Koç (Örnek)', deliverer: 'Ayşe Çelik (Birim Amiri)', startDate: '2026-10-18', startKm: 26200, fuelLevel: 'Full', ext: 'Hatasız', int: 'Temiz', eq: 'Tam' },
    { plate: '34 GRK 11', personnel: 'Caner Güler (Örnek)', deliverer: 'Servetcan Küçüksolak (Birim Amiri)', startDate: '2026-08-28', startKm: 53800, fuelLevel: '3/4', ext: 'Sağ ayna kapağı çizik (Örnek)', int: 'Klima ve multimedya sorunsuz', eq: 'Tam' },
    { plate: '53 GRK 12', personnel: 'Yusuf Aksoy (Örnek)', deliverer: 'Burak Şahin (Birim Amiri)', startDate: '2026-09-03', startKm: 56900, fuelLevel: 'Full', ext: 'Kasa içi koruma kaplamalı, hatasız', int: 'Temiz', eq: '4x4 ekipman ve trafik seti tam' },
    { plate: '08 GRK 14', personnel: 'Onur Çetin (Örnek)', deliverer: 'Burak Şahin (Birim Amiri)', startDate: '2026-11-01', startKm: 30400, fuelLevel: '3/4', ext: 'Hatasız', int: 'Sorunsuz', eq: 'Tam' },
    { plate: '34 GRK 15', personnel: 'Deniz Kurt (Örnek)', deliverer: 'Beyza Yıldırım (Birim Amiri)', startDate: '2026-10-11', startKm: 31900, fuelLevel: 'Full', ext: 'Hatasız', int: 'Temiz', eq: 'Tam' },
    { plate: '28 GRK 18', personnel: 'Tarık Eren (Örnek)', deliverer: 'Ayşe Çelik (Birim Amiri)', startDate: '2026-11-06', startKm: 42100, fuelLevel: 'Çeyrek (1/4)', ext: 'Ön kaputta küçük taş izi (Örnek)', int: 'Sorunsuz', eq: 'Tam' },
  ];

  for (const a of activeAssignments) {
    await prisma.assignment.create({
      data: {
        vehicleId: byPlate[a.plate].id,
        personnel: a.personnel,
        deliverer: a.deliverer,
        startDate: new Date(a.startDate),
        startKm: a.startKm,
        status: 'Aktif',
        fuelLevel: a.fuelLevel,
        exteriorNotes: a.ext,
        interiorNotes: a.int,
        equipmentNotes: a.eq,
        isDemo: true,
      },
    });
  }

  // Historical returned assignments (İade Edildi)
  const historyAssignments = [
    { plate: '61 GRK 07', personnel: 'Volkan Şen (Örnek)', deliverer: 'Mehmet Kaya (Birim Amiri)', startDate: '2026-05-01', startKm: 61500, endDate: '2026-11-18', endKm: 67800, fuelLevel: '3/4' },
    { plate: '52 GRK 10', personnel: 'Büşra Tan (Örnek)', deliverer: 'Ayşe Çelik (Birim Amiri)', startDate: '2026-07-10', startKm: 16200, endDate: '2026-11-25', endKm: 19400, fuelLevel: 'Full' },
    { plate: '53 GRK 13', personnel: 'İbrahim Yavuz (Örnek)', deliverer: 'Burak Şahin (Birim Amiri)', startDate: '2026-04-15', startKm: 88100, endDate: '2026-10-30', endKm: 94100, fuelLevel: 'Yarım (1/2)' },
    { plate: '34 GRK 16', personnel: 'Ece Aydın (Örnek)', deliverer: 'Beyza Yıldırım (Birim Amiri)', startDate: '2026-08-20', startKm: 8900, endDate: '2026-11-28', endKm: 12100, fuelLevel: 'Full' },
  ];

  for (const h of historyAssignments) {
    await prisma.assignment.create({
      data: {
        vehicleId: byPlate[h.plate].id,
        personnel: h.personnel,
        deliverer: h.deliverer,
        startDate: new Date(h.startDate),
        startKm: h.startKm,
        endDate: new Date(h.endDate),
        endKm: h.endKm,
        status: 'İade Edildi',
        fuelLevel: h.fuelLevel,
        exteriorNotes: 'İade kontrolünde ek hasar tespit edilmedi (Örnek)',
        interiorNotes: 'İç temizlik tamam',
        equipmentNotes: 'Tüm avadanlık eksiksiz teslim alındı',
        isDemo: true,
      },
    });
  }

  // Expenses & Fuel records across Oct-Dec 2026
  const sampleExpenses = [
    { plate: '34 GRK 01', type: 'Yakıt', amount: 2650, date: '2026-12-05', status: 'Ödendi', description: 'Şehir içi saha yakıt alımı (Örnek)', liters: 58.2, station: 'Shell Maslak' },
    { plate: '34 GRK 02', type: 'Yakıt', amount: 2380, date: '2026-12-04', status: 'Ödendi', description: 'Dağıtım rotası yakıt alımı (Örnek)', liters: 52.4, station: 'Opet İkitelli' },
    { plate: '34 GRK 03', type: 'Bakım/Onarım', amount: 14800, date: '2026-12-03', status: 'Onay Bekliyor (Proforma)', description: '90.000 KM periyodik bakım & balata proforması (Örnek)', liters: null, station: null },
    { plate: '61 GRK 05', type: 'Yakıt', amount: 1920, date: '2026-12-02', status: 'Ödendi', description: 'Trabzon bölge yakıt alımı (Örnek)', liters: 42.1, station: 'BP Trabzon' },
    { plate: '61 GRK 06', type: 'Lastik Değişimi', amount: 18400, date: '2026-12-01', status: 'Ödenecek (Fatura Girildi)', description: '4 adet kışlık ticari lastik değişimi (Örnek)', liters: null, station: null },
    { plate: '52 GRK 09', type: 'Bakım/Onarım', amount: 21500, date: '2026-12-02', status: 'Fatura Bekleniyor (Onaylandı)', description: 'Debriyaj seti ve şanzıman bakımı (Örnek)', liters: null, station: null },
    { plate: '34 GRK 11', type: 'Yakıt', amount: 2890, date: '2026-12-06', status: 'Ödendi', description: 'İstanbul-Kocaeli saha yakıtı (Örnek)', liters: 63.5, station: 'Petrol Ofisi Ataşehir' },
    { plate: '34 GRK 11', type: 'OGS/HGS', amount: 1450, date: '2026-12-01', status: 'Ödendi', description: 'Aralık ayı köprü ve otoyol geçişleri (Örnek)', liters: null, station: null },
    { plate: '53 GRK 12', type: 'Yakıt', amount: 3420, date: '2026-12-04', status: 'Ödendi', description: 'Rize saha şantiye yakıtı (Örnek)', liters: 75.0, station: 'Opet Rize' },
    { plate: '34 GRK 15', type: 'Trafik Cezası', amount: 1506, date: '2026-11-28', status: 'Ödenecek (Fatura Girildi)', description: 'Hız sınırı ihlali erken ödeme tutarı (Örnek)', liters: null, station: null },
    { plate: '34 GRK 17', type: 'Bakım/Onarım', amount: 16200, date: '2026-12-05', status: 'Onay Bekliyor (Proforma)', description: 'Enjektör temizliği ve fren disk değişimi (Örnek)', liters: null, station: null },
    { plate: '28 GRK 18', type: 'Yakıt', amount: 2150, date: '2026-12-03', status: 'Ödendi', description: 'Giresun saha yakıt alımı (Örnek)', liters: 47.3, station: 'Shell Giresun' },
    { plate: '34 GRK 04', type: 'Temizlik/Yıkama', amount: 650, date: '2026-12-02', status: 'Ödendi', description: 'İç-dış detaylı yıkama (Örnek)', liters: null, station: null },
    { plate: '52 GRK 08', type: 'Yakıt', amount: 1780, date: '2026-11-26', status: 'Ödendi', description: 'Ordu merkez yakıt alımı (Örnek)', liters: 39.2, station: 'Opet Ordu' },
    { plate: '08 GRK 14', type: 'Yakıt', amount: 2210, date: '2026-11-22', status: 'Ödendi', description: 'Artvin bölge yakıt alımı (Örnek)', liters: 48.6, station: 'Petrol Ofisi Artvin' },
    { plate: '34 GRK 01', type: 'Lastik Değişimi', amount: 13600, date: '2026-11-15', status: 'Ödendi', description: 'Kış lastiği sökme-takma ve yeni takım (Örnek)', liters: null, station: null },
    { plate: '34 GRK 02', type: 'Sigorta/Kasko', amount: 19800, date: '2026-11-10', status: 'Ödenecek (Fatura Girildi)', description: 'Zorunlu trafik sigortası yenileme teklifi (Örnek)', liters: null, station: null },
    { plate: '61 GRK 06', type: 'Yakıt', amount: 3890, date: '2026-11-20', status: 'Ödendi', description: 'Karadeniz lojistik yakıt alımı (Örnek)', liters: 85.4, station: 'Shell Trabzon' },
    { plate: '34 GRK 03', type: 'Yakıt', amount: 2490, date: '2026-11-18', status: 'Ödendi', description: 'Saha yakıt fişi (Örnek)', liters: 54.7, station: 'BP Avcılar' },
    { plate: '34 GRK 04', type: 'Yakıt', amount: 2340, date: '2026-11-14', status: 'Ödendi', description: 'Şehir içi benzin alımı (Örnek)', liters: 51.2, station: 'Shell Zincirlikuyu' },
    { plate: '34 GRK 01', type: 'Yakıt', amount: 2520, date: '2026-11-08', status: 'Ödendi', description: 'Kasım 1. dönem yakıt (Örnek)', liters: 55.4, station: 'Opet Mecidiyeköy' },
    { plate: '61 GRK 05', type: 'Yakıt', amount: 1850, date: '2026-11-09', status: 'Ödendi', description: 'Kasım ayı yakıt alımı (Örnek)', liters: 40.6, station: 'BP Trabzon' },
  ];

  for (const e of sampleExpenses) {
    await prisma.expense.create({
      data: {
        vehicleId: byPlate[e.plate].id,
        plate: e.plate,
        type: e.type,
        amount: e.amount,
        date: new Date(e.date),
        status: e.status,
        description: e.description,
        liters: e.liters,
        station: e.station,
        isDemo: true,
      },
    });
  }

  // Monthly KM logs (for Fuel L/100km calculations)
  const monthlyKms = [
    { plate: '34 GRK 01', month: '12', year: '2026', distance: 1050 },
    { plate: '34 GRK 02', month: '12', year: '2026', distance: 920 },
    { plate: '61 GRK 05', month: '12', year: '2026', distance: 840 },
    { plate: '34 GRK 11', month: '12', year: '2026', distance: 1120 },
    { plate: '53 GRK 12', month: '12', year: '2026', distance: 980 },
    { plate: '28 GRK 18', month: '12', year: '2026', distance: 790 },
    { plate: '34 GRK 01', month: '11', year: '2026', distance: 1100 },
    { plate: '34 GRK 03', month: '11', year: '2026', distance: 950 },
    { plate: '34 GRK 04', month: '11', year: '2026', distance: 810 },
    { plate: '61 GRK 05', month: '11', year: '2026', distance: 880 },
    { plate: '61 GRK 06', month: '11', year: '2026', distance: 1340 },
    { plate: '52 GRK 08', month: '11', year: '2026', distance: 760 },
    { plate: '08 GRK 14', month: '11', year: '2026', distance: 890 },
  ];

  await prisma.monthlyKm.createMany({
    data: monthlyKms.map(k => ({ ...k, isDemo: true })),
  });

  // Proforma Approvals
  await prisma.approval.createMany({
    data: [
      { plate: '34 GRK 03', type: 'Bakım', amount: 14800, date: '2026-12-03', description: '90.000 KM periyodik bakım + ön fren balata (Örnek)', proformaName: 'proforma_34GRK03_bakim.pdf', status: 'Onay Bekliyor', isDemo: true },
      { plate: '34 GRK 17', type: 'Onarım', amount: 16200, date: '2026-12-05', description: 'Enjektör temizliği ve ön disk değişimi (Örnek)', proformaName: 'proforma_34GRK17_onarim.pdf', status: 'Onay Bekliyor', isDemo: true },
      { plate: '61 GRK 06', type: 'Bakım', amount: 11400, date: '2026-12-06', description: '120.000 KM ağır bakım & triger seti (Örnek)', proformaName: 'proforma_61GRK06_triger.pdf', status: 'Onay Bekliyor', isDemo: true },
      { plate: '52 GRK 09', type: 'Onarım', amount: 21500, date: '2026-12-01', description: 'Debriyaj baskı balata seti (Örnek)', proformaName: 'proforma_52GRK09_debriyaj.pdf', status: 'Onaylandı', isDemo: true },
      { plate: '61 GRK 06', type: 'Lastik', amount: 18400, date: '2026-11-29', description: '4 adet kışlık ticari lastik değişimi (Örnek)', proformaName: 'proforma_61GRK06_lastik.pdf', status: 'Masrafa İşlendi', isDemo: true },
      { plate: '34 GRK 02', type: 'Lastik', amount: 15900, date: '2026-11-24', description: 'Ekstra jant takımı talebi (Örnek)', proformaName: 'proforma_34GRK02_jant.pdf', status: 'Reddedildi', isDemo: true },
    ],
  });

  // Accident Records
  await prisma.accident.createMany({
    data: [
      { plate: '52 GRK 09', date: '2026-11-27', driver: 'Ali Veli (Örnek)', faultRate: '%100 Karşı Tarafta', status: 'Serviste Onarımda', amount: 24500, description: 'Arka tampon çarpma hasarı, kasko/karşı taraf rücu dosyası (Örnek)', isDemo: true },
      { plate: '34 GRK 17', date: '2026-12-01', driver: 'Hasan Kaya (Örnek)', faultRate: '%50 - %50', status: 'Eksper Aşamasında', amount: 18900, description: 'Kavşakta yan sürtme hasarı, eksper raporu bekleniyor (Örnek)', isDemo: true },
      { plate: '28 GRK 18', date: '2026-12-04', driver: 'Tarık Eren (Örnek)', faultRate: 'Belirsiz / Bekliyor', status: 'Tutanak Bekleniyor', amount: 9500, description: 'Park halinde sağ çamurluk sürtmesi (Örnek)', isDemo: true },
      { plate: '34 GRK 01', date: '2026-10-14', driver: 'Ahmet Yılmaz (Örnek)', faultRate: '%100 Karşı Tarafta', status: 'Tamamlandı', amount: 12300, description: 'Ön far ve tampon onarımı tamamlandı (Örnek)', isDemo: true },
    ],
  });

  console.log('Seeded 20 sample vehicles and related demo records successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
