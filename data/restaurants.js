import { IMAGES as IMG } from "./images.js";

/**
 * Quán ăn có thật quanh Đại học Bách khoa Hà Nội (HUST).
 *
 * Nguồn:
 *  - "osm": tên và tọa độ lấy từ OpenStreetMap (© OpenStreetMap contributors, ODbL), tra ngày 21/12/2026.
 *  - "web": tên, địa chỉ (và giá/giờ mở cửa nếu có) từ Foody, menuqr.vn và các bài tổng hợp quán quanh Bách Khoa.
 *    Tọa độ của nhóm này được ước lượng theo số nhà trên tuyến phố (đối chiếu các ngõ trên OpenStreetMap), sai số vài chục mét.
 *
 * Lưu ý: thực đơn, giá từng món và thời gian phục vụ là GIÁ THAM KHẢO do nhóm ước lượng,
 * ảnh món là ảnh minh họa, đánh giá đi kèm là ĐÁNH GIÁ MẪU (ghi rõ trong tên tác giả).
 * Hãy thay bằng dữ liệu khảo sát thực tế khi có.
 */

/**
 * Thông tin từng món phục vụ bài toán "ăn kịp giờ vào lớp" (ƯỚC LƯỢNG theo loại món, chưa đo tại quán):
 * [phút lên món, phút ăn, mang đi được?, loại ("main" món chính | "side" gọi kèm | "drink" đồ uống), mô tả cụ thể]
 */
const MENU_DETAILS = {
  "nha-an-a15/com-suat": [2, 15, true, "main", "Cơm + 2 món mặn chọn tại quầy (thịt kho, đậu sốt, trứng...), rau luộc, canh. Món có sẵn, lấy là ăn."],
  "nha-an-a15/com-ga": [3, 15, true, "main", "Cơm trắng, đùi/má đùi gà rán hoặc luộc, dưa góp. Gà làm sẵn, chỉ cần lấy suất."],
  "nha-an-a15/com-trung": [2, 12, true, "main", "Cơm, trứng rán, rau và canh. Suất nhỏ, ăn nhanh nhất ở nhà ăn."],
  "nha-an-sv-quoc-te/com-suat": [2, 15, true, "main", "Cơm + món mặn theo thực đơn ngày, rau, canh. Tự chọn tại quầy."],
  "nha-an-sv-quoc-te/bun-xao": [5, 12, true, "main", "Bún hoặc mì xào thịt bò/gà với rau cải. Xào theo lượt nên chờ lâu hơn cơm."],
  "nha-an-sv-quoc-te/com-chay": [2, 15, true, "main", "Cơm, đậu phụ sốt cà, rau xào, canh rau. Món có sẵn."],
  "cang-tin-b5-9/com-suat": [2, 15, true, "main", "Cơm + 1–2 món mặn có sẵn, rau, canh."],
  "cang-tin-b5-9/bun-bo": [4, 15, false, "main", "Bún, thịt bò tái/chín, nước dùng nóng. Món nước, khó mang đi."],
  "cang-tin-b5-9/mi-tom": [4, 10, false, "main", "Mì gói nấu với trứng và rau. Ăn nhanh khi chỉ còn ít phút."],
  "bun-oc-chuoi-dau/bun-oc": [4, 15, false, "main", "Bún, ốc luộc, cà chua, đậu rán, nước dùng chua nhẹ. Món nước nóng, nên ngồi ăn."],
  "bun-oc-chuoi-dau/bun-oc-chuoi-dau": [5, 18, false, "main", "Bún ốc thêm chuối xanh, đậu om, tía tô. Phần no, ăn lâu hơn bún ốc thường."],
  "bun-oc-chuoi-dau/them-dau": [1, 0, false, "side", "Đậu rán thêm, gọi kèm bát bún."],
  "lotteria-bach-khoa/com-ga": [5, 12, true, "main", "Cơm trắng, gà rán sốt, salad bắp cải. Có hộp mang đi."],
  "lotteria-bach-khoa/combo-ga": [6, 15, true, "main", "2 miếng gà rán, khoai tây chiên, nước ngọt."],
  "lotteria-bach-khoa/burger": [5, 8, true, "main", "Burger bò, rau, sốt. Cầm tay ăn được khi vừa đi vừa ăn."],
  "popeyes-le-thanh-nghi/com-ga": [5, 12, true, "main", "Cơm, gà rán giòn, salad. Có hộp mang đi."],
  "popeyes-le-thanh-nghi/combo-2-mieng": [6, 15, true, "main", "2 miếng gà, khoai, nước ngọt. Phần lớn, hợp đi nhóm."],
  "popeyes-le-thanh-nghi/burger-ga": [5, 8, true, "main", "Burger gà giòn, rau, sốt. Ăn nhanh, mang đi tiện."],
  "maru-tran-dai-nghia/tokbokki": [10, 20, false, "main", "Gà rán sốt cay ngọt với bánh gạo tokbokki. Nấu theo order, nên ngồi ăn."],
  "maru-tran-dai-nghia/kimbap": [4, 10, true, "main", "Cơm cuộn rong biển với trứng, xúc xích, rau củ. Cắt sẵn, mang đi tiện."],
  "maru-tran-dai-nghia/com-tron": [7, 15, true, "main", "Cơm trộn rau củ, thịt bò, trứng, sốt gochujang."],
  "banh-mi-vo-ong-vang-141/thap-cam": [3, 8, true, "main", "Bánh mì pate, chả, thịt nguội, dưa chua, rau thơm. Quán bán mang đi."],
  "banh-mi-vo-ong-vang-141/pate-trung": [3, 7, true, "main", "Bánh mì pate với trứng ốp, dưa chua. Suất nhẹ, ăn nhanh."],
  "banh-mi-vo-ong-vang-141/xuc-xich": [3, 7, true, "main", "Bánh mì xúc xích nướng, sốt, dưa leo."],
  "com-tho-bach-khoa/tho-ga": [8, 15, true, "main", "Cơm nấu trong thố đất với gà, nấm, trứng. Phải chờ thố chín."],
  "com-tho-bach-khoa/tho-bo": [8, 15, true, "main", "Cơm thố thịt bò, rau cải, trứng. Phần no."],
  "com-tho-bach-khoa/tho-trung": [7, 12, true, "main", "Cơm thố trứng và xúc xích. Rẻ nhất thực đơn."],
  "ong-gia-bach-khoa/banh-mi": [2, 7, true, "main", "Bánh mì pate, chả, dưa chua. Mua là đi ngay."],
  "ong-gia-bach-khoa/banh-bao": [1, 5, true, "main", "Bánh bao nhân thịt trứng cút, hấp sẵn."],
  "ong-gia-bach-khoa/sua-dau": [1, 3, true, "drink", "Sữa đậu nành đóng chai."],
  "youone-hotdog/hotdog-pho-mai": [5, 8, true, "main", "Xúc xích bọc phô mai kéo sợi, chiên xù kiểu Hàn. Cầm tay ăn được."],
  "youone-hotdog/hotdog-xuc-xich": [5, 7, true, "main", "Hotdog xúc xích chiên xù, rắc đường và sốt."],
  "youone-hotdog/tra-dao": [3, 5, true, "drink", "Trà đào, đá."],
  "kfc-tran-dai-nghia/com-ga": [5, 12, true, "main", "Cơm, gà rán/gà sốt, salad. Có hộp mang đi."],
  "kfc-tran-dai-nghia/combo": [6, 15, true, "main", "2 miếng gà rán, khoai, nước ngọt."],
  "kfc-tran-dai-nghia/burger": [5, 8, true, "main", "Burger tôm, rau, sốt. Ăn nhanh."],
  "quan-thi-met/met-nho": [8, 20, false, "main", "Bún lá, đậu rán, chả cốm, mắm tôm, rau thơm. Món ngồi ăn, mất thời gian."],
  "quan-thi-met/met-day-du": [10, 25, false, "main", "Mẹt thêm thịt luộc, dồi, nem. Hợp khi nghỉ dài hoặc đi nhóm."],
  "quan-thi-met/nem": [3, 0, false, "side", "Nem rán thêm, gọi kèm mẹt."],
  "bun-rieu-huyen-anh/bun-rieu": [4, 15, false, "main", "Bún, riêu cua, đậu rán, cà chua, rau sống. Món nước nóng."],
  "bun-rieu-huyen-anh/bun-rieu-oc": [5, 15, false, "main", "Bún riêu cua thêm ốc."],
  "bun-rieu-huyen-anh/bun-rieu-suon": [5, 18, false, "main", "Bún riêu cua thêm sườn sụn. Phần no, ăn lâu hơn."],
  "banh-mi-vo-ong-vang-tqb/thap-cam": [3, 8, true, "main", "Bánh mì pate, chả, thịt nguội, dưa chua. Quán bán mang đi."],
  "banh-mi-vo-ong-vang-tqb/pate-trung": [3, 7, true, "main", "Bánh mì pate trứng ốp. Suất nhẹ, mua về lớp ăn kịp."],
  "hoa-qua-dam-ngo-36/hoa-qua-dam": [3, 10, true, "main", "Xoài, dưa hấu, thanh long, mít dầm với nước cốt dừa và đá bào."],
  "hoa-qua-dam-ngo-36/sua-chua": [3, 10, true, "main", "Hoa quả dầm thêm sữa chua. Món mát, không thay bữa chính."],
  "lau-phan-tqb/buffet": [10, 60, false, "main", "Buffet lẩu: nồi nước dùng, thịt, rau, viên thả lẩu. Cần ít nhất 1 tiếng."],
  "lau-phan-tqb/nuoc": [1, 0, false, "drink", "Nước ngọt lon."],
  "banh-mi-dung-hanh/gio-cha": [2, 7, true, "main", "Bánh mì kẹp giò lụa, chả, dưa chuột. Mua là đi."],
  "banh-mi-dung-hanh/pate": [2, 6, true, "main", "Bánh mì pate, dưa chuột, rau mùi."],
  "bun-oc-chuc-thuy/bun-oc": [4, 15, false, "main", "Bún, ốc, cà chua, đậu rán, nước dùng chua. Món nước, nên ngồi ăn."],
  "bun-oc-chuc-thuy/bun-oc-suon": [5, 18, false, "main", "Bún ốc thêm sườn sụn. Phần no."],
  "bun-cha-chan/bun-cha": [6, 18, true, "main", "Bún, chả miếng và chả viên nướng than, nước mắm chua ngọt, rau sống."],
  "bun-cha-chan/nem": [3, 0, false, "side", "Nem rán thêm, gọi kèm bún chả."],
  "com-tam-oc-sai-gon/suon": [6, 15, true, "main", "Cơm tấm, sườn nướng, bì, chả trứng, mỡ hành, nước mắm."],
  "com-tam-oc-sai-gon/suon-trung": [7, 15, true, "main", "Cơm tấm sườn nướng thêm trứng ốp."],
  "nha-an-a15/com-chay": [2, 15, true, "main", "Cơm, đậu phụ, rau xào, canh. Món có sẵn tại quầy."],
  "cang-tin-b5-9/mi-xao": [6, 12, true, "main", "Mì xào rau cải và trứng hoặc thịt bò. Xào theo lượt nên chờ lâu hơn cơm."],
  "bun-rieu-huyen-anh/them-dau": [1, 0, false, "side", "Đậu rán thêm, gọi kèm bát bún."],
  "banh-mi-vo-ong-vang-tqb/xuc-xich": [3, 7, true, "main", "Bánh mì xúc xích nướng, sốt, dưa leo."],
  "banh-mi-dung-hanh/trung": [3, 7, true, "main", "Bánh mì trứng ốp, dưa chuột, tương ớt."],
  "bun-cha-chan/bun-nem": [6, 15, true, "main", "Bún ăn với nem rán, nước mắm chua ngọt, rau sống."],
  "com-tho-tqb/tho-ga": [8, 15, true, "main", "Cơm nấu trong thố đất với gà, nấm, trứng. Phải chờ thố chín."],
  "com-tho-tqb/tho-bo": [8, 15, true, "main", "Cơm thố thịt bò, rau cải, trứng. Phần no."],
  "com-tho-tqb/tho-trung": [7, 12, true, "main", "Cơm thố trứng ốp la. Rẻ nhất thực đơn."],
  "bun-oc-tqb/bun-oc": [4, 15, false, "main", "Bún, ốc luộc, cà chua, nước dùng chua nhẹ. Món nước nóng, nên ngồi ăn."],
  "bun-oc-tqb/bun-oc-dau": [5, 16, false, "main", "Bún ốc thêm đậu rán, tía tô."],
  "bun-oc-tqb/them-dau": [1, 0, false, "side", "Đậu rán thêm, gọi kèm bát bún."],
  "hai-quay/quay-nong": [4, 8, true, "main", "Quẩy chiên nóng, chấm sốt. Bữa nhẹ, cầm tay ăn được."],
  "hai-quay/quay-sua-dau": [4, 10, true, "main", "Quẩy nóng ăn cùng sữa đậu."],
  "hai-quay/tra-dao": [3, 5, true, "drink", "Trà đào, đá."],
  "bo-to-quan-moc/bo-to": [15, 45, false, "main", "Bò tơ tái chanh/nướng ăn kèm rau, chấm tương. Món ngồi nhậu, không hợp nghỉ trưa."],
  "bo-to-quan-moc/lau": [15, 50, false, "main", "Lẩu bò cho nhóm 3–4 người. Cần ít nhất 1 tiếng."]
};

const SAMPLE = "(đánh giá mẫu)";
let reviewSeq = 0;
function sampleReviews(id, rows) {
  return rows.map(([author, stars, speed, hygiene, text], i) => ({
    id: `${id}-rv${++reviewSeq}`,
    author: `${author} ${SAMPLE}`,
    stars,
    speed,
    hygiene,
    text,
    createdAt: new Date(Date.UTC(2026, 11, 8 + (i * 3 + reviewSeq) % 12, 4 + (reviewSeq % 3), (reviewSeq * 7) % 60)).toISOString()
  }));
}

const SAMPLE_CROWD_PRESETS = [
  { level: "Vắng", waitMinutes: 2, note: "Còn 12 chỗ" },
  { level: "Vừa", waitMinutes: 5, note: "Còn 5 bàn" },
  { level: "Đông", waitMinutes: 10, note: "Còn 2 chỗ" },
  { level: "Vắng", waitMinutes: 3, note: "Còn 8 bàn" },
  { level: "Vừa", waitMinutes: 6, note: "Còn 4 bàn" },
  { level: "Hết bàn", waitMinutes: 15, note: "0 chỗ" },
  { level: "Vắng", waitMinutes: 2, note: "Còn 10 chỗ" },
  { level: "Đông", waitMinutes: 11, note: "Còn 1 bàn" },
  { level: "Vừa", waitMinutes: 5, note: "Còn 6 chỗ" },
  null
];
let crowdSeq = 0;

function shop({ id, name, category, address, lat, lng, avgPrice, eatMinutes, serviceMinutes, image, menu, reviews, source }) {
  const preset = SAMPLE_CROWD_PRESETS[crowdSeq++ % SAMPLE_CROWD_PRESETS.length];
  return {
    id,
    name,
    category,
    address,
    lat,
    lng,
    avgPrice,
    eatMinutes,
    serviceMinutes,
    crowdSource: preset ? "Khảo sát mẫu tại quán" : "time-slot-estimate",
    crowdUpdatedAt: preset ? "2026-12-23T04:30:00.000Z" : null,
    crowdProfile: preset ? [{ startHour: 0, endHour: 24, level: preset.level, waitMinutes: preset.waitMinutes, note: preset.note }] : [],
    source,
    image,
    menu: menu.map(([mid, mname, price, description, mimg]) => {
      const detail = MENU_DETAILS[`${id}/${mid}`];
      if (!detail) throw new Error(`Thiếu MENU_DETAILS cho ${id}/${mid}`);
      const [prepMinutes, eatMinutes, takeaway, kind, desc] = detail;
      return {
        id: mid,
        name: mname,
        price,
        description: desc || description,
        image: mimg,
        prepMinutes,
        eatMinutes,
        takeaway,
        kind
      };
    }),
    reviews: sampleReviews(id, reviews)
  };
}

export const restaurants = [
  // ===== Trong khuôn viên / sát trường (OpenStreetMap) =====
  shop({
    id: "nha-an-a15",
    name: "Nhà ăn A15 (Nhà ăn 1-5)",
    category: "Cơm suất · Nhà ăn",
    address: "15 Tạ Quang Bửu (Nhà A15), ĐHBK Hà Nội",
    lat: 21.00439, lng: 105.8476,
    avgPrice: 30000, eatMinutes: 15, serviceMinutes: 4,
    image: IMG.comSuat, source: "osm",
    menu: [
      ["com-suat", "Cơm suất 2 món", 30000, "Cơm, 2 món mặn tự chọn, rau và canh.", IMG.comSuat, true],
      ["com-ga", "Cơm gà", 35000, "Cơm kèm gà rán hoặc gà luộc.", IMG.comGa, true],
      ["com-trung", "Cơm trứng", 25000, "Suất nhẹ, giá thấp.", IMG.comTrung],
      ["com-chay", "Cơm chay", 25000, "Đậu, rau theo ngày.", IMG.comChay]
    ],
    reviews: [
      ["Sinh viên K68", 4, 5, 4, "Lấy cơm theo kiểu tự chọn nên ra suất rất nhanh."],
      ["Sinh viên K67", 4, 4, 4, "Gần các giảng đường D, tiện ăn giữa hai ca."]
    ]
  }),
  shop({
    id: "nha-an-sv-quoc-te",
    name: "Nhà ăn sinh viên quốc tế",
    category: "Cơm suất · Nhà ăn",
    address: "Khu KTX B8, ĐHBK Hà Nội",
    lat: 21.00543, lng: 105.84641,
    avgPrice: 35000, eatMinutes: 15, serviceMinutes: 5,
    image: IMG.comChay, source: "osm",
    menu: [
      ["com-suat", "Cơm suất", 35000, "Cơm, món mặn theo ngày, rau và canh.", IMG.comSuat, true],
      ["bun-xao", "Bún/mì xào", 30000, "Thay đổi theo ngày.", IMG.miXao],
      ["com-chay", "Cơm chay", 30000, "Đậu, rau và món chay theo ngày.", IMG.comChay]
    ],
    reviews: [
      ["Sinh viên K68", 4, 4, 5, "Chỗ ngồi rộng, sạch sẽ."],
      ["Sinh viên K69", 4, 4, 4, "Giờ cao điểm hơi đông nhưng xếp hàng nhanh."]
    ]
  }),
  shop({
    id: "cang-tin-b5-9",
    name: "Căng tin B5-9",
    category: "Cơm · Bún · Căng tin",
    address: "Khu KTX B5–B9, ĐHBK Hà Nội",
    lat: 21.00624, lng: 105.84712,
    avgPrice: 30000, eatMinutes: 15, serviceMinutes: 5,
    image: IMG.bunBo, source: "osm",
    menu: [
      ["com-suat", "Cơm suất", 30000, "Cơm và món mặn theo ngày.", IMG.comSuat, true],
      ["bun-bo", "Bún bò", 35000, "Bát bún nóng, ăn nhanh.", IMG.bunBo],
      ["mi-tom", "Mì trứng", 20000, "Bữa nhẹ khi sát giờ học.", IMG.miTrung],
      ["mi-xao", "Mì xào", 30000, "Xào theo lượt.", IMG.miXao]
    ],
    reviews: [
      ["Sinh viên KTX", 4, 4, 3, "Rẻ, tiện cho người ở KTX."],
      ["Sinh viên K67", 3, 4, 3, "Món đơn giản nhưng đủ no."]
    ]
  }),
  shop({
    id: "bun-oc-chuoi-dau",
    name: "Bún Ốc Chuối Đậu",
    category: "Bún ốc",
    address: "Gần KTX B7, khu ĐHBK Hà Nội",
    lat: 21.00596, lng: 105.84584,
    avgPrice: 35000, eatMinutes: 18, serviceMinutes: 6,
    image: IMG.bunOcDau, source: "osm",
    menu: [
      ["bun-oc", "Bún ốc", 30000, "Ốc, cà chua, nước dùng chua nhẹ.", IMG.bunOc, true],
      ["bun-oc-chuoi-dau", "Bún ốc chuối đậu", 40000, "Thêm chuối đậu om.", IMG.bunOcDau, true],
      ["them-dau", "Thêm đậu rán", 10000, "Gọi kèm.", IMG.dauRan]
    ],
    reviews: [
      ["Sinh viên K68", 5, 4, 4, "Ngồi gần trường, đi bộ vài phút là tới."],
      ["Sinh viên K66", 4, 3, 4, "Trưa hay phải chờ chỗ ngồi."]
    ]
  }),
  shop({
    id: "lotteria-bach-khoa",
    name: "Lotteria Bách Khoa",
    category: "Gà rán · Burger",
    address: "Góc Lê Thanh Nghị – Trần Đại Nghĩa, Hai Bà Trưng",
    lat: 21.00197, lng: 105.84523,
    avgPrice: 65000, eatMinutes: 15, serviceMinutes: 6,
    image: IMG.burgerBo, source: "osm",
    menu: [
      ["com-ga", "Cơm gà sốt", 45000, "Phần cơm gọn, ăn nhanh.", IMG.comGa, true],
      ["combo-ga", "Combo gà rán + nước", 75000, "Gà rán, khoai, nước.", IMG.gaRan, true],
      ["burger", "Burger bò", 45000, "Có thể mang đi.", IMG.burgerBo]
    ],
    reviews: [
      ["Sinh viên K68", 4, 4, 5, "Sạch, có điều hòa, ra món nhanh."],
      ["Sinh viên K67", 3, 4, 4, "Hơi đắt so với cơm bình dân."]
    ]
  }),
  shop({
    id: "popeyes-le-thanh-nghi",
    name: "Popeyes Lê Thanh Nghị",
    category: "Gà rán",
    address: "104 Lê Thanh Nghị, Hai Bà Trưng",
    lat: 21.002, lng: 105.8463,
    avgPrice: 75000, eatMinutes: 15, serviceMinutes: 6,
    image: IMG.gaRan, source: "osm",
    menu: [
      ["com-ga", "Cơm gà giòn", 55000, "Phần cơm một người.", IMG.comGa, true],
      ["combo-2-mieng", "Combo 2 miếng gà", 89000, "Gà, khoai, nước.", IMG.gaRan, true],
      ["burger-ga", "Burger gà", 55000, "Có thể mang đi.", IMG.burgerGa]
    ],
    reviews: [
      ["Sinh viên K69", 4, 4, 5, "Không gian sạch, hợp đi nhóm."],
      ["Sinh viên K68", 4, 4, 4, "Ngân sách sinh viên thì thỉnh thoảng mới ăn."]
    ]
  }),

  // ===== Phố Trần Đại Nghĩa (Foody / bài tổng hợp, tọa độ ước lượng theo số nhà) =====
  shop({
    id: "maru-tran-dai-nghia",
    name: "Maru – Đồ ăn Hàn Quốc",
    category: "Đồ Hàn · Tokbokki",
    address: "133 Trần Đại Nghĩa, Hai Bà Trưng",
    lat: 21.002, lng: 105.8452,
    avgPrice: 50000, eatMinutes: 20, serviceMinutes: 10,
    image: IMG.comTron, source: "web",
    menu: [
      ["tokbokki", "Gà sốt tokbokki", 55000, "Món được nhắc nhiều ở quán.", IMG.tokbokki, true],
      ["kimbap", "Kimbap", 35000, "Ăn nhanh hoặc mang đi.", IMG.kimbap, true],
      ["com-tron", "Cơm trộn", 50000, "Phần một người.", IMG.comTron]
    ],
    reviews: [
      ["Sinh viên K68", 4, 3, 4, "Đông vào giờ trưa, nên gọi trước."],
      ["Sinh viên K67", 5, 3, 4, "Hợp đi nhóm 3–4 người."]
    ]
  }),
  shop({
    id: "banh-mi-vo-ong-vang-141",
    name: "Bánh Mì Vợ Ong Vàng",
    category: "Bánh mì (mang đi)",
    address: "141 Trần Đại Nghĩa, Hai Bà Trưng",
    lat: 21.0017, lng: 105.8452,
    avgPrice: 25000, eatMinutes: 8, serviceMinutes: 3,
    image: IMG.banhMi, source: "web",
    menu: [
      ["thap-cam", "Bánh mì thập cẩm", 25000, "Chỉ bán mang đi.", IMG.banhMi, true],
      ["pate-trung", "Bánh mì pate trứng", 20000, "Suất nhẹ khi sát giờ.", IMG.banhMiTrung, true],
      ["xuc-xich", "Bánh mì xúc xích", 25000, "Mang về lớp ăn.", IMG.banhMiXucXich]
    ],
    reviews: [
      ["Sinh viên K68", 5, 5, 4, "Mua mang đi, không mất thời gian ngồi."],
      ["Sinh viên K69", 4, 5, 4, "Nhiều vị để chọn."]
    ]
  }),
  shop({
    id: "com-tho-bach-khoa",
    name: "Cơm Thố Bách Khoa",
    category: "Cơm thố",
    address: "157 Trần Đại Nghĩa, Hai Bà Trưng",
    lat: 21.0011, lng: 105.8453,
    avgPrice: 40000, eatMinutes: 18, serviceMinutes: 8,
    image: IMG.thoGa, source: "web",
    menu: [
      ["tho-ga", "Cơm thố gà", 40000, "Món phổ biến, giá trong khoảng 25–50k.", IMG.thoGa, true],
      ["tho-bo", "Cơm thố bò", 50000, "Phần no.", IMG.thoBo, true],
      ["tho-trung", "Cơm thố trứng xúc xích", 30000, "Suất rẻ.", IMG.thoTrung]
    ],
    reviews: [
      ["Sinh viên K67", 4, 4, 4, "Giá hợp túi tiền, quán quen của nhiều bạn."],
      ["Sinh viên K68", 4, 3, 4, "Giờ cao điểm phải đợi thố chín."]
    ]
  }),
  shop({
    id: "ong-gia-bach-khoa",
    name: "Ông Già Bách Khoa – Bánh mì & Bánh bao",
    category: "Bánh mì · Bánh bao",
    address: "2B2 Ngõ 213 Trần Đại Nghĩa, Hai Bà Trưng",
    lat: 20.9982, lng: 105.8462,
    avgPrice: 20000, eatMinutes: 8, serviceMinutes: 3,
    image: IMG.banhBao, source: "web",
    menu: [
      ["banh-mi", "Bánh mì", 20000, "Giá trong khoảng 5–30k.", IMG.banhMiThit, true],
      ["banh-bao", "Bánh bao", 15000, "Ăn nhanh, mang đi.", IMG.banhBao, true],
      ["sua-dau", "Sữa đậu", 8000, "Uống kèm.", IMG.suaDau]
    ],
    reviews: [
      ["Sinh viên K66", 4, 5, 4, "Rẻ, tiện mua mang đi."],
      ["Sinh viên K68", 4, 5, 3, "Đi bộ hơi xa nếu học ở dãy C."]
    ]
  }),
  shop({
    id: "youone-hotdog",
    name: "Youone Hotdog",
    category: "Hotdog Hàn · Ăn nhanh",
    address: "7 Ngõ 94 Trần Đại Nghĩa, Hai Bà Trưng",
    lat: 20.99796, lng: 105.84549,
    avgPrice: 35000, eatMinutes: 10, serviceMinutes: 5,
    image: IMG.hotdogPhoMai, source: "osm",
    menu: [
      ["hotdog-pho-mai", "Hotdog phô mai", 35000, "Món chính của quán.", IMG.hotdogPhoMai, true],
      ["hotdog-xuc-xich", "Hotdog xúc xích", 30000, "Ăn nhanh, mang đi.", IMG.hotdog],
      ["tra-dao", "Trà đào", 25000, "Đồ uống kèm.", IMG.traDao]
    ],
    reviews: [
      ["Sinh viên K69", 4, 4, 4, "Mở 10:00–21:30, hợp bữa nhẹ."],
      ["Sinh viên K68", 4, 4, 4, "Không gian nhỏ, nên mang đi."]
    ]
  }),
  shop({
    id: "kfc-tran-dai-nghia",
    name: "KFC Trần Đại Nghĩa",
    category: "Gà rán",
    address: "Phố Trần Đại Nghĩa (gần ngõ 100), Hai Bà Trưng",
    lat: 20.99774, lng: 105.84578,
    avgPrice: 75000, eatMinutes: 15, serviceMinutes: 6,
    image: IMG.gaRan2, source: "osm",
    menu: [
      ["com-ga", "Cơm gà", 49000, "Phần cơm một người.", IMG.comGa, true],
      ["combo", "Combo gà rán", 89000, "Gà, khoai, nước.", IMG.gaRan2, true],
      ["burger", "Burger tôm", 49000, "Có thể mang đi.", IMG.burgerTom]
    ],
    reviews: [
      ["Sinh viên K67", 4, 4, 5, "Ổn định, sạch sẽ."],
      ["Sinh viên K68", 3, 4, 4, "Hơi xa trường nếu nghỉ ngắn."]
    ]
  }),
  shop({
    id: "quan-thi-met",
    name: "Quán Thị Mẹt",
    category: "Bún đậu mắm tôm",
    address: "Phố Trần Đại Nghĩa, Hai Bà Trưng",
    lat: 20.99698, lng: 105.84597,
    avgPrice: 45000, eatMinutes: 25, serviceMinutes: 10,
    image: IMG.bunDauDayDu, source: "osm",
    menu: [
      ["met-nho", "Mẹt bún đậu 1 người", 45000, "Bún, đậu, chả cốm.", IMG.bunDau, true],
      ["met-day-du", "Mẹt đầy đủ", 65000, "Thêm thịt, lòng, nem.", IMG.bunDauDayDu, true],
      ["nem", "Thêm nem rán", 15000, "Gọi kèm.", IMG.nem]
    ],
    reviews: [
      ["Sinh viên K68", 5, 3, 4, "Ngon nhưng ngồi ăn lâu, hợp khi nghỉ dài."],
      ["Sinh viên K67", 4, 3, 4, "Đi nhóm vui, giờ trưa đông."]
    ]
  }),
  shop({
    id: "bun-rieu-huyen-anh",
    name: "Bún riêu Huyền Anh",
    category: "Bún riêu",
    address: "245 Trần Đại Nghĩa, Hai Bà Trưng",
    lat: 20.997, lng: 105.8459,
    avgPrice: 35000, eatMinutes: 18, serviceMinutes: 7,
    image: IMG.bunRieuOc, source: "web",
    menu: [
      ["bun-rieu", "Bún riêu cua", 35000, "Riêu cua, đậu rán.", IMG.bunRieu, true],
      ["bun-rieu-oc", "Bún riêu ốc", 40000, "Thêm ốc.", IMG.bunRieuOc],
      ["bun-rieu-suon", "Bún riêu sườn", 45000, "Phần no.", IMG.bunRieuSuon],
      ["them-dau", "Thêm đậu rán", 10000, "Gọi kèm.", IMG.dauRan]
    ],
    reviews: [
      ["Sinh viên K68", 4, 4, 4, "Nước dùng vừa miệng."],
      ["Sinh viên K69", 4, 4, 3, "Hơi xa nếu học dãy C."]
    ]
  }),

  // ===== Tạ Quang Bửu / Lê Thanh Nghị (bài tổng hợp, tọa độ ước lượng) =====
  shop({
    id: "banh-mi-vo-ong-vang-tqb",
    name: "Bánh Mì Vợ Ong Vàng (Tạ Quang Bửu)",
    category: "Bánh mì (mang đi)",
    address: "10 Tạ Quang Bửu, Hai Bà Trưng",
    lat: 21.0051, lng: 105.8473,
    avgPrice: 25000, eatMinutes: 8, serviceMinutes: 3,
    image: IMG.banhMiThit, source: "web",
    menu: [
      ["thap-cam", "Bánh mì thập cẩm", 25000, "Chỉ bán mang đi.", IMG.banhMi, true],
      ["pate-trung", "Bánh mì pate trứng", 20000, "Suất nhẹ khi sát giờ.", IMG.banhMiTrung, true],
      ["xuc-xich", "Bánh mì xúc xích", 25000, "Mang về lớp ăn.", IMG.banhMiXucXich]
    ],
    reviews: [
      ["Sinh viên K67", 5, 5, 4, "Ngay cạnh trường, mua xong về lớp kịp."],
      ["Sinh viên K68", 4, 5, 4, "Giờ trưa có hàng nhưng đi nhanh."]
    ]
  }),
  shop({
    id: "hoa-qua-dam-ngo-36",
    name: "Hoa Quả Dầm Ngõ 36 Lê Thanh Nghị",
    category: "Hoa quả dầm · Tráng miệng",
    address: "16 Ngõ 36 Lê Thanh Nghị, Hai Bà Trưng",
    lat: 21.0037, lng: 105.8498,
    avgPrice: 15000, eatMinutes: 12, serviceMinutes: 4,
    image: IMG.hoaQua, source: "web",
    menu: [
      ["hoa-qua-dam", "Hoa quả dầm", 13000, "Giá tham khảo khoảng 13k/bát.", IMG.hoaQua, true],
      ["sua-chua", "Hoa quả dầm sữa chua", 16000, "Thêm sữa chua.", IMG.hoaQuaSuaChua, true]
    ],
    reviews: [
      ["Sinh viên K68", 5, 4, 4, "Món mát sau bữa trưa."],
      ["Sinh viên K66", 4, 4, 4, "Ngõ nhỏ, hơi khó tìm lần đầu."]
    ]
  }),
  shop({
    id: "lau-phan-tqb",
    name: "Lẩu Phan",
    category: "Lẩu buffet",
    address: "Số 109 E7 Tạ Quang Bửu, Hai Bà Trưng",
    lat: 21.00167, lng: 105.84918,
    avgPrice: 140000, eatMinutes: 60, serviceMinutes: 10,
    image: IMG.lau, source: "web",
    menu: [
      ["buffet", "Buffet lẩu", 139000, "Hợp đi nhóm buổi tối, không hợp nghỉ trưa ngắn.", IMG.lau, true],
      ["nuoc", "Nước ngọt", 15000, "Gọi thêm.", IMG.nuocNgot]
    ],
    reviews: [
      ["Sinh viên K67", 4, 3, 4, "Đi nhóm buổi tối thì hợp."],
      ["Sinh viên K68", 4, 3, 4, "Nghỉ trưa ngắn thì không kịp."]
    ]
  }),

  // ===== Ngoài cổng phía bắc (Lê Đại Hành, Mai Hắc Đế, Hoa Lư) – OpenStreetMap =====
  shop({
    id: "banh-mi-dung-hanh",
    name: "Bánh Mì Giò Chả Dũng Hạnh",
    category: "Bánh mì giò chả",
    address: "20 Lê Đại Hành, Hai Bà Trưng",
    lat: 21.00984, lng: 105.85008,
    avgPrice: 25000, eatMinutes: 8, serviceMinutes: 4,
    image: IMG.banhMiGioCha, source: "osm",
    menu: [
      ["gio-cha", "Bánh mì giò chả", 25000, "Món chính của quán.", IMG.banhMiGioCha, true],
      ["pate", "Bánh mì pate", 20000, "Mang đi.", IMG.banhMiThit],
      ["trung", "Bánh mì trứng", 20000, "Mang đi.", IMG.banhMiTrung]
    ],
    reviews: [
      ["Sinh viên K68", 4, 5, 4, "Mua nhanh, nhưng đi bộ khá xa."],
      ["Sinh viên K69", 4, 4, 4, "Hợp khi học buổi chiều ở C1."]
    ]
  }),
  shop({
    id: "bun-oc-chuc-thuy",
    name: "Bún Ốc Chúc Thúy",
    category: "Bún ốc",
    address: "109 Mai Hắc Đế, Hai Bà Trưng",
    lat: 21.0095, lng: 105.85086,
    avgPrice: 40000, eatMinutes: 18, serviceMinutes: 7,
    image: IMG.bunOcSuon, source: "osm",
    menu: [
      ["bun-oc", "Bún ốc", 40000, "Ốc, cà chua.", IMG.bunOc, true],
      ["bun-oc-suon", "Bún ốc sườn sụn", 50000, "Phần no.", IMG.bunOcSuon]
    ],
    reviews: [
      ["Sinh viên K67", 4, 4, 4, "Ngon, nhưng cần khoảng nghỉ dài."],
      ["Sinh viên K68", 4, 3, 4, "Trưa đông khách."]
    ]
  }),
  shop({
    id: "bun-cha-chan",
    name: "Bún Chả Chan",
    category: "Bún chả",
    address: "114 Mai Hắc Đế, Hai Bà Trưng",
    lat: 21.01022, lng: 105.85067,
    avgPrice: 45000, eatMinutes: 20, serviceMinutes: 8,
    image: IMG.bunCha, source: "osm",
    menu: [
      ["bun-cha", "Bún chả", 45000, "Chả nướng, nước chấm.", IMG.bunCha, true],
      ["bun-nem", "Bún nem", 40000, "Nem rán, nước chấm.", IMG.nem],
      ["nem", "Thêm nem", 15000, "Gọi kèm.", IMG.nem]
    ],
    reviews: [
      ["Sinh viên K69", 4, 4, 4, "Nướng thơm, đi nhóm ổn."],
      ["Sinh viên K68", 4, 3, 4, "Xa trường, chỉ đi khi nghỉ dài."]
    ]
  }),
  shop({
    id: "com-tam-oc-sai-gon",
    name: "Cơm tấm Ốc Sài Gòn",
    category: "Cơm tấm",
    address: "21 Đoàn Trần Nghiệp, Hai Bà Trưng",
    lat: 21.01176, lng: 105.84839,
    avgPrice: 50000, eatMinutes: 18, serviceMinutes: 8,
    image: IMG.comTamSuon, source: "osm",
    menu: [
      ["suon", "Cơm tấm sườn", 50000, "Sườn nướng, bì chả.", IMG.comTamSuon, true],
      ["suon-trung", "Cơm tấm sườn trứng", 60000, "Thêm trứng ốp.", IMG.comTamTrung]
    ],
    reviews: [
      ["Sinh viên K68", 4, 4, 4, "Phần đầy đặn."],
      ["Sinh viên K67", 4, 3, 4, "Hơi xa, phải đi bộ hơn 10 phút."]
    ]
  }),
  shop({
    id: "bo-to-quan-moc",
    name: "Bò tơ quán Mộc",
    category: "Bò tơ · Nhà hàng",
    address: "2 Hoa Lư, Hai Bà Trưng",
    lat: 21.01018, lng: 105.84767,
    avgPrice: 150000, eatMinutes: 50, serviceMinutes: 15,
    image: IMG.boNuong, source: "osm",
    menu: [
      ["bo-to", "Bò tơ (suất)", 150000, "Hợp liên hoan nhóm, không hợp nghỉ trưa.", IMG.boNuong, true],
      ["lau", "Lẩu bò", 250000, "Cho nhóm 3–4 người.", IMG.lauBo]
    ],
    reviews: [
      ["Sinh viên K66", 4, 3, 4, "Đi liên hoan lớp thì hợp."],
      ["Sinh viên K68", 4, 2, 4, "Không kịp nếu nghỉ trưa ngắn."]
    ]
  }),

  // ===== Bổ sung 23/12/2026 (FPT Shop, Foody, bài tổng hợp). Chưa có đánh giá: để người dùng thật viết. =====
  shop({
    id: "com-tho-tqb",
    name: "Cơm Thố Bách Khoa (Tạ Quang Bửu)",
    category: "Cơm thố",
    address: "111K2 Ngõ 48 Tạ Quang Bửu, Hai Bà Trưng",
    lat: 21.0030, lng: 105.8484,
    avgPrice: 40000, eatMinutes: 18, serviceMinutes: 8,
    image: IMG.thoBo, source: "web",
    menu: [
      ["tho-ga", "Cơm thố gà", 40000, "Giá trong khoảng 25–65k.", IMG.thoGa, true],
      ["tho-bo", "Cơm thố bò", 50000, "Phần no.", IMG.thoBo, true],
      ["tho-trung", "Cơm thố ốp la", 30000, "Suất rẻ.", IMG.thoTrung]
    ],
    reviews: []
  }),
  shop({
    id: "bun-oc-tqb",
    name: "Bún ốc Tạ Quang Bửu",
    category: "Bún ốc",
    address: "107 K2 TT Bách Khoa, Tạ Quang Bửu, Hai Bà Trưng",
    lat: 21.0031, lng: 105.8482,
    avgPrice: 30000, eatMinutes: 16, serviceMinutes: 5,
    image: IMG.bunOc, source: "web",
    menu: [
      ["bun-oc", "Bún ốc", 25000, "Giá trong khoảng 25–35k.", IMG.bunOc, true],
      ["bun-oc-dau", "Bún ốc đậu", 30000, "Thêm đậu rán.", IMG.bunOcDau, true],
      ["them-dau", "Thêm đậu rán", 10000, "Gọi kèm.", IMG.dauRan]
    ],
    reviews: []
  }),
  shop({
    id: "hai-quay",
    name: "Quẩy nóng Hải Quẩy",
    category: "Quẩy nóng · Ăn vặt",
    address: "109 E7 Tạ Quang Bửu, Hai Bà Trưng",
    lat: 21.00170, lng: 105.84915,
    avgPrice: 30000, eatMinutes: 10, serviceMinutes: 4,
    image: IMG.quay, source: "web",
    menu: [
      ["quay-nong", "Quẩy nóng", 25000, "Bữa nhẹ, ăn nhanh.", IMG.quay, true],
      ["quay-sua-dau", "Quẩy + sữa đậu", 35000, "Ăn kèm sữa đậu.", IMG.quay],
      ["tra-dao", "Trà đào", 20000, "Đồ uống kèm.", IMG.traDao]
    ],
    reviews: []
  })
];

/** Mô tả nguồn hiển thị ở trang chi tiết quán. */
export const SOURCE_NOTES = {
  osm: "Tên & vị trí quán: OpenStreetMap. Giá, thực đơn, ảnh: tham khảo/minh họa.",
  web: "Tên & địa chỉ quán: Foody và các bài tổng hợp quán quanh Bách Khoa (vị trí ước lượng theo số nhà). Giá, thực đơn, ảnh: tham khảo/minh họa."
};
