import { demoRestaurants } from "./demo-restaurants.js";

/** Dữ liệu mẫu quán quanh Đại học Bách khoa Hà Nội (HUST). Giá VND, ảnh minh họa món. */
const originalRestaurants = [
  {
    id: "com-tam-co-nam",
    name: "Cơm Tấm Cô Năm",
    category: "Cơm tấm",
    address: "12 Đại Cồ Việt, Hai Bà Trưng, Hà Nội",
    lat: 21.00715,
    lng: 105.84255,
    avgPrice: 35000,
    eatMinutes: 18,
    serviceMinutes: 8,
    crowdSource: "counter",
    image: "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=1200&q=80",
    menu: [
      { id: "suon", name: "Cơm tấm sườn", price: 35000, description: "Sườn nướng, bì, mỡ hành. Suất sinh viên gọi nhiều nhất.", image: "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=800&q=80", popular: true },
      { id: "bi", name: "Cơm tấm bì chả", price: 30000, description: "Bì, chả trứng, đồ chua. Ăn nhanh giữa hai ca.", image: "https://images.unsplash.com/photo-1455619452474-d2be8b1e70cd?auto=format&fit=crop&w=800&q=80", popular: true },
      { id: "suon-trung", name: "Cơm tấm sườn trứng", price: 40000, description: "Thêm trứng ốp. Phần no, phù hợp nếu tiết sau dài.", image: "https://images.unsplash.com/photo-1495214783159-3503fd1b572d?auto=format&fit=crop&w=800&q=80", popular: false }
    ],
    reviews: [
      { id: "ct1", author: "Lan Anh", stars: 5, speed: 4, hygiene: 4, text: "Giờ nghỉ trưa đông nhưng bê món khá nhanh, bàn ổn.", createdAt: "2026-12-07T04:10:00.000Z" },
      { id: "ct2", author: "Minh Quân", stars: 4, speed: 5, hygiene: 4, text: "Gần cổng Đại Cồ Việt, kịp về D9 nếu gọi suất sẵn.", createdAt: "2026-12-08T05:02:00.000Z" }
    ]
  },
  {
    id: "banh-mi-ba-lan",
    name: "Bánh Mì Bà Lan",
    category: "Bánh mì",
    address: "Cổng phụ nhà D9, đường Trần Đại Nghĩa, Hà Nội",
    lat: 21.00435,
    lng: 105.84315,
    avgPrice: 20000,
    eatMinutes: 10,
    serviceMinutes: 3,
    crowdSource: "counter",
    image: "https://images.unsplash.com/photo-1600454309261-3dc9b7597637?auto=format&fit=crop&w=1200&q=80",
    menu: [
      { id: "thit", name: "Bánh mì thịt nướng", price: 20000, description: "Pate, thịt nướng, đồ chua. Ăn tại chỗ hoặc mang đi.", image: "https://images.unsplash.com/photo-1600454309261-3dc9b7597637?auto=format&fit=crop&w=800&q=80", popular: true },
      { id: "trung", name: "Bánh mì trứng", price: 15000, description: "Suất nhẹ khi sắp đến giờ vào lớp.", image: "https://images.unsplash.com/photo-1553909489-cd47e0907980?auto=format&fit=crop&w=800&q=80", popular: true },
      { id: "dac-biet", name: "Bánh mì đặc biệt", price: 25000, description: "Đủ nhân, vẫn xong trong khoảng 10 phút.", image: "https://images.unsplash.com/photo-1509722747041-616f39b57569?auto=format&fit=crop&w=800&q=80", popular: false }
    ],
    reviews: [
      { id: "bm1", author: "Hà My", stars: 5, speed: 5, hygiene: 4, text: "Ra món gần như ngay. Hợp khi chỉ còn một tiết trống ngắn.", createdAt: "2026-12-08T06:20:00.000Z" },
      { id: "bm2", author: "Đức Anh", stars: 4, speed: 5, hygiene: 3, text: "Nhanh và rẻ. Chỗ ngồi ít, thường ăn đứng.", createdAt: "2026-12-09T03:40:00.000Z" }
    ]
  },
  {
    id: "bun-cha-34",
    name: "Bún Chả 34",
    category: "Bún chả",
    address: "34 Trần Đại Nghĩa, Hai Bà Trưng, Hà Nội",
    lat: 21.00555,
    lng: 105.84435,
    avgPrice: 40000,
    eatMinutes: 22,
    serviceMinutes: 10,
    crowdSource: "counter",
    image: "https://images.unsplash.com/photo-1526318472351-c75fcf070305?auto=format&fit=crop&w=1200&q=80",
    menu: [
      { id: "bun-cha", name: "Bún chả Hà Nội", price: 40000, description: "Chả nướng than, nước mắm chua ngọt, rau sống.", image: "https://images.unsplash.com/photo-1526318472351-c75fcf070305?auto=format&fit=crop&w=800&q=80", popular: true },
      { id: "nem", name: "Thêm nem cua bể", price: 15000, description: "Một chiếc nem, gọi kèm khi đi nhóm.", image: "https://images.unsplash.com/photo-1534422298391-e4f8c172dddb?auto=format&fit=crop&w=800&q=80", popular: true },
      { id: "nuoc", name: "Trà đá", price: 5000, description: "Tách lạnh, phục vụ cùng bún.", image: "https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=800&q=80", popular: false }
    ],
    reviews: [
      { id: "bc1", author: "Thu Hà", stars: 5, speed: 4, hygiene: 4, text: "Nước chấm ổn, bếp ra đĩa đều. Nên đến trước 11h40.", createdAt: "2026-12-06T05:15:00.000Z" },
      { id: "bc2", author: "Quốc Bảo", stars: 4, speed: 3, hygiene: 5, text: "Bàn sạch. Giờ cao điểm phải chờ thêm vài phút.", createdAt: "2026-12-09T04:48:00.000Z" }
    ]
  },
  {
    id: "pho-ga-bach-khoa",
    name: "Phở Gà Bách Khoa",
    category: "Phở",
    address: "18 Tạ Quang Bửu, Hai Bà Trưng, Hà Nội",
    lat: 21.0049,
    lng: 105.8451,
    avgPrice: 35000,
    eatMinutes: 20,
    serviceMinutes: 9,
    crowdSource: "counter",
    image: "https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?auto=format&fit=crop&w=1200&q=80",
    menu: [
      { id: "pho-ga", name: "Phở gà", price: 35000, description: "Nước trong, thịt gà xé. Suất phổ biến với sinh viên.", image: "https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?auto=format&fit=crop&w=800&q=80", popular: true },
      { id: "pho-tai", name: "Phở tái", price: 40000, description: "Thịt tái, bánh phở dai.", image: "https://images.unsplash.com/photo-1555126634-323283e090fa?auto=format&fit=crop&w=800&q=80", popular: true },
      { id: "quay", name: "Quẩy", price: 5000, description: "Một chiếc, ăn kèm.", image: "https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=800&q=80", popular: false }
    ],
    reviews: [
      { id: "pg1", author: "Ngọc", stars: 4, speed: 4, hygiene: 5, text: "Bát sạch, nước dùng không bị mặn. Đi bộ từ thư viện khoảng 8 phút.", createdAt: "2026-12-08T02:25:00.000Z" },
      { id: "pg2", author: "Khôi", stars: 5, speed: 4, hygiene: 4, text: "Gọi xong là có bát, hợp giờ nghỉ trưa.", createdAt: "2026-12-09T06:05:00.000Z" }
    ]
  },
  {
    id: "com-nha-c1",
    name: "Cơm Văn Phòng Nhà C1",
    category: "Cơm văn phòng",
    address: "Khu nhà C1, Đại học Bách khoa Hà Nội",
    lat: 21.0059,
    lng: 105.8462,
    avgPrice: 25000,
    eatMinutes: 15,
    serviceMinutes: 4,
    crowdSource: "counter",
    image: "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=1200&q=80",
    menu: [
      { id: "suat-ga", name: "Suất gà xối mỡ", price: 30000, description: "Cơm, gà, rau luộc. Xuất trong vài phút.", image: "https://images.unsplash.com/photo-1598103442097-8b74394b95c6?auto=format&fit=crop&w=800&q=80", popular: true },
      { id: "suat-thit", name: "Suất thịt kho", price: 25000, description: "Canh trong ngày và dưa góp.", image: "https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=800&q=80", popular: true },
      { id: "suat-dau", name: "Suất đậu sốt cà", price: 20000, description: "Suất chay nhẹ, giá thấp.", image: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=800&q=80", popular: false }
    ],
    reviews: [
      { id: "c1", author: "Phương", stars: 4, speed: 5, hygiene: 3, text: "Nhanh, no, đúng tầm ví sinh viên. Chỗ ngồi cơ bản.", createdAt: "2026-12-07T06:30:00.000Z" },
      { id: "c2", author: "Trí", stars: 4, speed: 5, hygiene: 4, text: "Lấy suất mang về lớp nếu sắp hết giờ nghỉ.", createdAt: "2026-12-09T01:12:00.000Z" }
    ]
  },
  {
    id: "bun-dau-le-thanh-nghi",
    name: "Bún Đậu Lê Thanh Nghị",
    category: "Bún đậu",
    address: "52 Lê Thanh Nghị, Hai Bà Trưng, Hà Nội",
    lat: 21.0027,
    lng: 105.8474,
    avgPrice: 55000,
    eatMinutes: 30,
    serviceMinutes: 12,
    crowdSource: "counter",
    image: "https://images.unsplash.com/photo-1455619452474-d2be8b1e70cd?auto=format&fit=crop&w=1200&q=80",
    menu: [
      { id: "me-nho", name: "Mẹt nhỏ", price: 45000, description: "Đậu, chả cốm, bún. Vừa một người đói.", image: "https://images.unsplash.com/photo-1455619452474-d2be8b1e70cd?auto=format&fit=crop&w=800&q=80", popular: true },
      { id: "me-vua", name: "Mẹt vừa", price: 75000, description: "Cho hai người. Cần khung nghỉ dài.", image: "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=800&q=80", popular: true },
      { id: "cha", name: "Thêm chả cốm", price: 15000, description: "Một miếng chả rán.", image: "https://images.unsplash.com/photo-1529042410759-befb1204b468?auto=format&fit=crop&w=800&q=80", popular: false }
    ],
    reviews: [
      { id: "bd1", author: "My", stars: 5, speed: 3, hygiene: 4, text: "Ngon nhưng ngồi ăn lâu, chỉ nên đi khi còn hơn một tiếng.", createdAt: "2026-12-05T07:00:00.000Z" },
      { id: "bd2", author: "Long", stars: 4, speed: 2, hygiene: 4, text: "Giờ 12h phải chờ chỗ. Không hợp ca học sát.", createdAt: "2026-12-08T05:55:00.000Z" }
    ]
  },
  {
    id: "chay-an-lac",
    name: "Quán Chay An Lạc",
    category: "Món chay",
    address: "27 Trần Đại Nghĩa, Hai Bà Trưng, Hà Nội",
    lat: 21.0061,
    lng: 105.8439,
    avgPrice: 30000,
    eatMinutes: 18,
    serviceMinutes: 7,
    crowdSource: "counter",
    image: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=1200&q=80",
    menu: [
      { id: "com-chay", name: "Cơm chay thập cẩm", price: 30000, description: "Nấm, đậu, rau theo ngày.", image: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=800&q=80", popular: true },
      { id: "bun-chay", name: "Bún chay", price: 30000, description: "Nước thanh, nhiều rau.", image: "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=800&q=80", popular: true },
      { id: "che", name: "Chè đậu xanh", price: 12000, description: "Món tráng miệng nhẹ.", image: "https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=800&q=80", popular: false }
    ],
    reviews: [
      { id: "ch1", author: "Hương", stars: 5, speed: 4, hygiene: 5, text: "Bếp gọn, bàn sạch. Ra món đều.", createdAt: "2026-12-07T03:18:00.000Z" },
      { id: "ch2", author: "Nam", stars: 4, speed: 4, hygiene: 5, text: "Giá ổn với suất chay gần trường.", createdAt: "2026-12-09T02:44:00.000Z" }
    ]
  },
  {
    id: "com-rang-dong-duong",
    name: "Cơm Rang Đông Dương",
    category: "Cơm rang",
    address: "9 Giải Phóng, Hai Bà Trưng, Hà Nội",
    lat: 21.0034,
    lng: 105.8412,
    avgPrice: 35000,
    eatMinutes: 16,
    serviceMinutes: 8,
    crowdSource: null,
    image: "https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=1200&q=80",
    menu: [
      { id: "rang-duong", name: "Cơm rang dưa bò", price: 35000, description: "Dưa cải, bò, hành. Suất một người.", image: "https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=800&q=80", popular: true },
      { id: "rang-hai-san", name: "Cơm rang hải sản", price: 45000, description: "Tôm, mực. Giá cao hơn suất bò.", image: "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=800&q=80", popular: false },
      { id: "trung-chien", name: "Trứng chiên", price: 8000, description: "Thêm đĩa trứng.", image: "https://images.unsplash.com/photo-1482049016688-2d3e1b311543?auto=format&fit=crop&w=800&q=80", popular: true }
    ],
    reviews: [
      { id: "cr1", author: "Vy", stars: 4, speed: 4, hygiene: 3, text: "Món ổn. Quán chưa có người đếm chỗ chờ nên mình không rõ đông hay không.", createdAt: "2026-12-06T08:10:00.000Z" },
      { id: "cr2", author: "Sơn", stars: 3, speed: 3, hygiene: 4, text: "Được việc khi muốn ăn mặn nhanh. Chỗ ngồi hẹp.", createdAt: "2026-12-08T07:22:00.000Z" }
    ]
  },
  {
    id: "mi-vit-tiem",
    name: "Mì Vịt Tiềm Giải Phóng",
    category: "Mì vịt",
    address: "145 Giải Phóng, Hoàng Mai, Hà Nội",
    lat: 20.9986,
    lng: 105.841,
    avgPrice: 70000,
    eatMinutes: 35,
    serviceMinutes: 18,
    crowdSource: "counter",
    image: "https://images.unsplash.com/photo-1557872943-16a5ac26437e?auto=format&fit=crop&w=1200&q=80",
    menu: [
      { id: "vit", name: "Mì vịt tiềm", price: 70000, description: "Ninh lâu, ăn chậm. Khó kịp ca học sát.", image: "https://images.unsplash.com/photo-1557872943-16a5ac26437e?auto=format&fit=crop&w=800&q=80", popular: true },
      { id: "mi-hoanh-thanh", name: "Mì hoành thánh", price: 45000, description: "Nhẹ hơn suất vịt.", image: "https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=800&q=80", popular: false }
    ],
    reviews: [
      { id: "mv1", author: "Khoa", stars: 4, speed: 2, hygiene: 4, text: "Ngon nhưng nấu lâu và quán xa cổng trường.", createdAt: "2026-12-04T09:00:00.000Z" },
      { id: "mv2", author: "Chi", stars: 4, speed: 2, hygiene: 4, text: "Chỉ đi cuối tuần hoặc khi không có tiết sau.", createdAt: "2026-12-07T09:30:00.000Z" }
    ]
  },
  {
    id: "lau-nuong-sv",
    name: "Lẩu Nướng Sinh Viên",
    category: "Lẩu nướng",
    address: "88 Lê Thanh Nghị, Hai Bà Trưng, Hà Nội",
    lat: 21.0012,
    lng: 105.8492,
    avgPrice: 90000,
    eatMinutes: 45,
    serviceMinutes: 15,
    crowdSource: "counter",
    image: "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1200&q=80",
    menu: [
      { id: "nuong", name: "Set nướng một người", price: 90000, description: "Thịt, rau, nước lẩu. Cần nhóm và nhiều thời gian.", image: "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=800&q=80", popular: true },
      { id: "lau", name: "Lẩu thái nhỏ", price: 120000, description: "Cho 2–3 người. Vượt ngân sách ăn trưa thường.", image: "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=800&q=80", popular: false }
    ],
    reviews: [
      { id: "ln1", author: "Đạt", stars: 4, speed: 2, hygiene: 3, text: "Hợp liên hoan, không hợp nghỉ trưa 45 phút.", createdAt: "2026-12-03T11:00:00.000Z" },
      { id: "ln2", author: "Linh", stars: 3, speed: 2, hygiene: 3, text: "Chờ than và ngồi lâu. Giá cao so với cơm bình dân.", createdAt: "2026-12-08T10:12:00.000Z" }
    ]
  }
];

export const legacyRestaurants = [...originalRestaurants, ...demoRestaurants];
