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
      { memberId: "demo-host-01", restaurantIds: ["nha-an-a15"], at: at(10, 4) },
      { memberId: "demo-member-01a", restaurantIds: ["nha-an-a15"], at: at(10, 4, 21) },
      { memberId: "demo-member-01b", restaurantIds: ["bun-oc-chuoi-dau"], at: at(10, 4, 22) }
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
      { memberId: "demo-host-02", restaurantIds: ["banh-mi-vo-ong-vang-tqb"], at: at(10, 5) },
      { memberId: "demo-member-02a", restaurantIds: ["nha-an-sv-quoc-te"], at: at(10, 5, 14) },
      { memberId: "demo-member-02c", restaurantIds: ["banh-mi-vo-ong-vang-tqb"], at: at(10, 5, 18) }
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
      { memberId: "demo-host-03", restaurantIds: ["com-tho-bach-khoa"], at: at(9, 5) },
      { memberId: "demo-member-03a", restaurantIds: ["com-tho-bach-khoa"], at: at(9, 5, 10) },
      { memberId: "demo-member-03b", restaurantIds: ["com-tho-bach-khoa"], at: at(9, 5, 15) }
    ],
    winnerId: "com-tho-bach-khoa",
    isDemo: true
  }
];
