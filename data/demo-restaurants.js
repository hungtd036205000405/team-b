const reviewTexts = [
  ["Khánh Linh K67", "Đồ ăn lên nhanh, giá vừa túi tiền sinh viên Bách Khoa.", 5, 5, 4],
  ["Đức Anh IT1", "Đi bộ từ D9 sang rất tiện, buổi trưa nên đi sớm một chút.", 4, 4, 4],
  ["Thảo Vy", "Suất ăn đầy đặn, cô chủ thân thiện, bàn ghế sạch sẽ.", 5, 4, 5],
  ["Hoàng Nam K66", "Vị ổn định, ra món khoảng 5-7 phút là có ăn ngay.", 4, 5, 4],
  ["Phương Anh", "Quán quen của nhóm mình mỗi khi nghỉ giữa tiết.", 5, 4, 4],
  ["Tuấn Minh", "Giá hợp lý so với khu vực Tạ Quang Bửu, khẩu phần no.", 4, 4, 4]
];

const menuImages = [
  "photo-1512058564366-18510be2db19",
  "photo-1546069901-ba9599a7e63c",
  "photo-1540189549336-e6e99c3679fe"
];

const definitions = [
  ["bun-rieu-ngo-62", "Bún Riêu Ngõ 62", "Bún riêu", "62 Đại Cồ Việt", 21.0067, 105.8438, 32000, 18, 7, "Bún riêu cua", "Bún riêu đầy đủ", "Bún riêu cua đồng, đậu rán và rau sống."],
  ["xoi-xeo-co-may", "Xôi Xéo Cô Mây", "Xôi", "Ngõ 36 Tạ Quang Bửu", 21.0039, 105.8458, 18000, 10, 3, "Xôi xéo pate", "Xôi gà xé", "Xôi nếp dẻo, hành phi và đồ ăn kèm."],
  ["com-suon-ly-thuong-kiet", "Cơm Sườn Lý Thường Kiệt", "Cơm sườn", "44 Lê Thanh Nghị", 21.0019, 105.8466, 38000, 20, 9, "Cơm sườn nướng", "Cơm gà nướng", "Cơm nóng, thịt nướng và rau theo ngày."],
  ["mi-tron-tb", "Mì Trộn Tạ Quang Bửu", "Mì trộn", "17 Tạ Quang Bửu", 21.0046, 105.846, 30000, 15, 6, "Mì trộn bò", "Mì trộn gà", "Mì trộn sốt nhà làm, thêm trứng và rau."],
  ["banh-cuon-ba-hanh", "Bánh Cuốn Bà Hạnh", "Bánh cuốn", "28 Trần Đại Nghĩa", 21.0052, 105.8434, 28000, 17, 8, "Bánh cuốn chả", "Bánh cuốn trứng", "Bánh cuốn nóng, hành khô và nước chấm."],
  ["bun-bo-hue-3-2", "Bún Bò Huế 3/2", "Bún bò Huế", "31 Giải Phóng", 21.0028, 105.8409, 42000, 23, 11, "Bún bò đặc biệt", "Bún bò tái", "Nước dùng đậm vị, có thể chọn mức cay."],
  ["com-ga-xoi-mo-d9", "Cơm Gà Xối Mỡ D9", "Cơm gà", "Ngõ 15 Tạ Quang Bửu", 21.0042, 105.8422, 33000, 16, 6, "Cơm gà xối mỡ", "Cơm gà luộc", "Gà giòn da, cơm và dưa góp."],
  ["hu-tieu-nam-vang", "Hủ Tiếu Nam Vang Nhỏ", "Hủ tiếu", "21 Lê Thanh Nghị", 21.0024, 105.848, 40000, 20, 10, "Hủ tiếu khô", "Hủ tiếu nước", "Tôm, thịt, trứng cút và nước dùng thanh."],
  ["banh-da-cua-hai-ba", "Bánh Đa Cua Hai Bà", "Bánh đa cua", "9 Trần Đại Nghĩa", 21.0056, 105.8457, 35000, 19, 8, "Bánh đa cua", "Bánh đa chả lá lốt", "Bánh đa đỏ, riêu cua và rau muống."],
  ["chao-suon-dem", "Cháo Sườn Ngõ Nhỏ", "Cháo", "Ngõ 40 Tạ Quang Bửu", 21.0037, 105.8468, 22000, 14, 5, "Cháo sườn quẩy", "Cháo trứng", "Cháo nóng, hợp bữa nhẹ giữa các tiết."],
  ["pho-cuon-truong-chinh", "Phở Cuốn Sinh Viên", "Phở cuốn", "50 Giải Phóng", 21.0015, 105.842, 45000, 22, 9, "Phở cuốn bò", "Phở chiên phồng", "Bò xào rau thơm cuốn bánh phở."],
  ["bun-moc-c1", "Bún Mọc Nhà C1", "Bún mọc", "Khu tập thể Bách Khoa, ngõ 17 Tạ Quang Bửu", 21.0058, 105.8471, 30000, 17, 7, "Bún mọc sườn", "Bún mọc giò", "Nước dùng nhẹ, mọc và sườn ninh mềm."],
  ["bun-ca-ngo-105", "Bún Cá Ngõ 105", "Bún cá", "105 Lê Thanh Nghị", 21.0018, 105.8491, 35000, 19, 8, "Bún cá rô", "Bún cá thập cẩm", "Cá chiên giòn, dọc mùng và nước dùng chua nhẹ."],
  ["pho-bo-ta-quang-buu", "Phở Bò Tạ Quang Bửu", "Phở bò", "40 Tạ Quang Bửu", 21.0048, 105.8437, 40000, 20, 9, "Phở bò tái", "Phở bò chín", "Bánh phở mềm, nước dùng thơm quế hồi."],
  ["mien-ga-dai-co-viet", "Miến Gà Đại Cồ Việt", "Miến gà", "29 Đại Cồ Việt", 21.0065, 105.8416, 33000, 18, 8, "Miến gà ta", "Miến măng gà", "Miến dong, gà xé và rau thơm."],
  ["bun-oc-ba-thu", "Bún Ốc Bà Thu", "Bún ốc", "Ngõ 32 Trần Đại Nghĩa", 21.0057, 105.8427, 38000, 22, 10, "Bún ốc nóng", "Bún ốc nguội", "Ốc, cà chua và rau sống theo mùa."],
  ["com-rang-ngo-9", "Cơm Rang Ngõ 9", "Cơm rang", "9 Lê Thanh Nghị", 21.003, 105.8477, 32000, 16, 7, "Cơm rang dưa bò", "Cơm rang gà", "Cơm rang tơi, ăn kèm dưa góp."],
  ["banh-goi-co-hoa", "Bánh Gối Cô Hoa", "Ăn vặt", "14 Trần Đại Nghĩa", 21.006, 105.844, 22000, 14, 5, "Bánh gối 2 chiếc", "Nem chua rán", "Đồ chiên nóng, phù hợp bữa nhẹ nhanh."],
  ["com-chay-tu-te", "Cơm Chay Từ Tế", "Cơm chay", "8 Tạ Quang Bửu", 21.0035, 105.8448, 28000, 17, 6, "Cơm chay ngày", "Bún trộn chay", "Món chay thay đổi theo ngày, nhiều rau."],
  ["bun-dau-ngo-40", "Bún Đậu Ngõ 40", "Bún đậu", "40 Lê Thanh Nghị", 21.0021, 105.8453, 45000, 25, 11, "Mẹt bún đậu nhỏ", "Bún đậu chả cốm", "Đậu rán, chả cốm và bún lá."],
  ["ga-ran-sinh-vien", "Gà Rán Sinh Viên", "Gà rán", "55 Giải Phóng", 21.0009, 105.8428, 39000, 18, 8, "Cơm gà giòn", "Gà rán 2 miếng", "Gà giòn, phần cơm gọn cho giờ nghỉ trưa."],
  ["mi-cay-cap-do", "Mì Cay Cấp Độ", "Mì cay", "20 Lê Thanh Nghị", 21.0027, 105.8487, 45000, 24, 12, "Mì cay bò", "Mì cay hải sản", "Chọn cấp độ cay, có thể gọi ít cay."],
  ["che-sua-chua-hoa-qua", "Chè & Sữa Chua Hoa Quả", "Tráng miệng", "Ngõ 36 Lê Thanh Nghị", 21.0032, 105.8494, 25000, 12, 4, "Chè thập cẩm", "Sữa chua hoa quả", "Món mát và đồ ăn nhẹ sau bữa chính."],
  ["banh-da-tron-d9", "Bánh Đa Trộn Cổng D9", "Bánh đa trộn", "Cổng D9, Tạ Quang Bửu", 21.0041, 105.8428, 27000, 13, 4, "Bánh đa trộn bò", "Bánh đa trộn nem", "Món trộn nhiều rau, có thể mang đi."]
];

export const demoRestaurants = definitions.map((row, index) => {
  const [id, name, category, street, lat, lng, avgPrice, eatMinutes, serviceMinutes, mainDish, secondDish, description] = row;
  const image = `https://images.unsplash.com/${menuImages[index % menuImages.length]}?auto=format&fit=crop&w=1200&q=80`;
  const menu = [mainDish, secondDish].map((dishName, itemIndex) => ({
    id: `${id}-dish-${itemIndex + 1}`,
    name: dishName,
    price: avgPrice + (itemIndex ? 5000 : 0),
    description,
    image: `https://images.unsplash.com/${menuImages[(index + itemIndex) % menuImages.length]}?auto=format&fit=crop&w=800&q=80`,
    popular: itemIndex === 0
  }));
  const picked = [0, 1, 2, 3].map((offset) => reviewTexts[(index + offset) % reviewTexts.length]);
  const reviews = picked.map(([author, text, stars, speed, hygiene], reviewIndex) => ({
    id: `seed-${id}-${reviewIndex + 1}`,
    author,
    stars,
    speed: Math.max(1, Math.min(5, speed + ((index + reviewIndex) % 2) - 0)),
    hygiene,
    text,
    createdAt: new Date(Date.UTC(2026, 11, 15 - reviewIndex, 4 + (index % 5), 10 + index)).toISOString()
  }));
  return {
    id, name, category,
    address: `${street}, Hai Bà Trưng, Hà Nội`,
    lat, lng, avgPrice, eatMinutes, serviceMinutes,
    crowdSource: "demo-counter",
    image, menu, reviews,
    isDemo: false
  };
});
