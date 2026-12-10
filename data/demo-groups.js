const at = (day, hour, minute = 20) => new Date(Date.UTC(2026, 11, day, hour, minute)).toISOString();

export const demoGroups = [
  {
    code: "TBDEMO1",
    name: "Team B ăn trưa D9 · Demo",
    lunchStart: "11:30",
    lunchEnd: "13:00",
    buildingId: "D9",
    hostId: "demo-host-01",
    status: "open",
    members: [
      { id: "demo-host-01", name: "Linh · demo" },
      { id: "demo-member-01a", name: "Minh · demo" },
      { id: "demo-member-01b", name: "Hà · demo" },
      { id: "demo-member-01c", name: "Quân · demo" }
    ],
    votes: [
      { memberId: "demo-host-01", restaurantIds: ["banh-mi-ba-lan", "com-tam-co-nam"], at: at(10, 4) },
      { memberId: "demo-member-01a", restaurantIds: ["com-tam-co-nam"], at: at(10, 4, 21) },
      { memberId: "demo-member-01b", restaurantIds: ["bun-cha-34", "banh-mi-ba-lan"], at: at(10, 4, 22) }
    ],
    winnerId: null,
    isDemo: true
  },
  {
    code: "TBDEMO2",
    name: "Ăn gần thư viện Tạ Quang Bửu · Demo",
    lunchStart: "12:00",
    lunchEnd: "13:30",
    buildingId: "TV",
    hostId: "demo-host-02",
    status: "open",
    members: [
      { id: "demo-host-02", name: "Trang · demo" },
      { id: "demo-member-02a", name: "Duy · demo" },
      { id: "demo-member-02b", name: "Mai · demo" },
      { id: "demo-member-02c", name: "Khánh · demo" },
      { id: "demo-member-02d", name: "An · demo" }
    ],
    votes: [
      { memberId: "demo-host-02", restaurantIds: ["pho-ga-bach-khoa", "bun-rieu-ngo-62"], at: at(10, 5) },
      { memberId: "demo-member-02a", restaurantIds: ["bun-rieu-ngo-62"], at: at(10, 5, 14) },
      { memberId: "demo-member-02c", restaurantIds: ["com-nha-c1", "pho-ga-bach-khoa"], at: at(10, 5, 18) }
    ],
    winnerId: null,
    isDemo: true
  },
  {
    code: "TBDEMO3",
    name: "Bữa trưa đã chốt · Demo",
    lunchStart: "11:45",
    lunchEnd: "13:00",
    buildingId: "C1",
    hostId: "demo-host-03",
    status: "confirmed",
    members: [
      { id: "demo-host-03", name: "Phúc · demo" },
      { id: "demo-member-03a", name: "Vy · demo" },
      { id: "demo-member-03b", name: "Sơn · demo" }
    ],
    votes: [
      { memberId: "demo-host-03", restaurantIds: ["com-rang-dong-duong"], at: at(9, 5) },
      { memberId: "demo-member-03a", restaurantIds: ["com-rang-dong-duong", "com-nha-c1"], at: at(9, 5, 10) },
      { memberId: "demo-member-03b", restaurantIds: ["com-rang-dong-duong"], at: at(9, 5, 15) }
    ],
    winnerId: "com-rang-dong-duong",
    isDemo: true
  }
];
