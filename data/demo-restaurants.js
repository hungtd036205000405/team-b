const reviewTexts = [
  ["Hương", "Đồ ăn lên nhanh, giá vừa túi tiền sinh viên.", 5, 4, 4],
  ["Minh", "Đi bộ từ trường khá tiện, giờ trưa nên đi sớm.", 4, 4, 4],
  ["Trang", "Suất ăn đầy đặn, quán bình dân và dễ tìm.", 5, 3, 4]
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
  ["bun-moc-c1", "Bún Mọc Nhà C1", "Bún mọc", "Khu tập thể Bách Khoa, ngõ 17 Tạ Quang Bửu", 21.0058, 105.8471, 30000, 17, 7, "Bún mọc sườn", "Bún mọc giò", "Nước dùng nhẹ, mọc và sườn ninh mềm."]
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
  const reviews = reviewTexts.map(([author, text, stars, speed, hygiene], reviewIndex) => ({
    id: `demo-${id}-${reviewIndex + 1}`,
    author: `${author} · dữ liệu mẫu`,
    stars,
    speed: Math.max(1, Math.min(5, speed + ((index + reviewIndex) % 3) - 1)),
    hygiene,
    text,
    createdAt: new Date(Date.UTC(2026, 11, 10 - reviewIndex, 5 + index % 5, 12 + index)).toISOString()
  }));
  return {
    id, name, category,
    address: `${street}, Hai Bà Trưng, Hà Nội`,
    lat, lng, avgPrice, eatMinutes, serviceMinutes,
    crowdSource: "demo-counter",
    image, menu, reviews,
    isDemo: true
  };
});
