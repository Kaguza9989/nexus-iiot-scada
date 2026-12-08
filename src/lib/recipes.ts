export interface RecipeStage {
  name: string;
  description: string;
  durationTicks: number;
  motorOn: boolean;
  frequencyHz: number;
  pumpOn: boolean;
  valvePercent: number;
}

export interface BatchRecipe {
  recipeKey: string;
  recipeName: string;
  subtitle: string;
  targetTempC: number;
  targetPressureBar: number;
  defaultVolumeLiters: number;
  stages: RecipeStage[];
}

export const BATCH_RECIPES: BatchRecipe[] = [
  {
    recipeKey: "MILK_PASTEURIZATION_75C",
    recipeName: "Thanh trùng Sữa tươi 75°C",
    subtitle: "Quy trình HTST chuẩn Nhà máy VSIP-02 bảo toàn dinh dưỡng & diệt khuẩn",
    targetTempC: 75,
    targetPressureBar: 4.8,
    defaultVolumeLiters: 2500,
    stages: [
      {
        name: "1. Bơm nạp liệu vào Bồn Thanh Trùng",
        description: "Kích hoạt Bơm PMP-01 nạp sữa tươi nguyên liệu, Van xả giữ mức 15%.",
        durationTicks: 8,
        motorOn: true,
        frequencyHz: 32,
        pumpOn: true,
        valvePercent: 15,
      },
      {
        name: "2. Gia nhiệt 75°C & Giữ áp ổn định",
        description: "Nâng biến tần MTR-01 lên 48Hz khuấy tuần hoàn, đóng Van giữ áp suất.",
        durationTicks: 10,
        motorOn: true,
        frequencyHz: 48,
        pumpOn: true,
        valvePercent: 10,
      },
      {
        name: "3. Làm lạnh nhanh trao đổi nhiệt",
        description: "Mở Van làm mát VLV-01 lên 85% hạ nhiệt nhanh tránh biến tính sữa.",
        durationTicks: 8,
        motorOn: true,
        frequencyHz: 35,
        pumpOn: true,
        valvePercent: 85,
      },
      {
        name: "4. Xả bồn & Hoàn tất đóng gói",
        description: "Mở Van xả 100%, giảm tốc độ biến tần về 22Hz đẩy thành phẩm qua chiết rót.",
        durationTicks: 8,
        motorOn: true,
        frequencyHz: 22,
        pumpOn: false,
        valvePercent: 100,
      },
    ],
  },
  {
    recipeKey: "JUICE_UHT_121C",
    recipeName: "Tiệt trùng UHT Nước trái cây 121°C",
    subtitle: "Gia áp cao tiệt trùng nhanh nước ép đóng hộp xuất khẩu",
    targetTempC: 121,
    targetPressureBar: 6.2,
    defaultVolumeLiters: 3000,
    stages: [
      {
        name: "1. Bơm nạp liệu dịch quả",
        description: "Nạp dịch quả vào bồn cao áp, kiểm tra lưu lượng đầu vào.",
        durationTicks: 8,
        motorOn: true,
        frequencyHz: 36,
        pumpOn: true,
        valvePercent: 20,
      },
      {
        name: "2. Gia nhiệt UHT & Nén áp cao",
        description: "Chạy biến tần 54Hz đạt áp suất cao, giữ nhiệt tiệt trùng nhanh.",
        durationTicks: 10,
        motorOn: true,
        frequencyHz: 54,
        pumpOn: true,
        valvePercent: 5,
      },
      {
        name: "3. Giải nhiệt hồi lưu",
        description: "Mở Van làm mát 90% cân bằng nhiệt độ đầu ra.",
        durationTicks: 8,
        motorOn: true,
        frequencyHz: 34,
        pumpOn: true,
        valvePercent: 90,
      },
      {
        name: "4. Xả bồn hoàn tất mẻ UHT",
        description: "Chuyển thành phẩm qua bồn vô trùng, hoàn tất lệnh sản xuất.",
        durationTicks: 8,
        motorOn: true,
        frequencyHz: 25,
        pumpOn: false,
        valvePercent: 100,
      },
    ],
  },
  {
    recipeKey: "AUTO_CIP_CLEANING",
    recipeName: "Quy trình Rửa đường ống CIP tự động",
    subtitle: "Vệ sinh khép kín bồn thanh trùng & đường ống bằng dung dịch kiềm/axit loãng",
    targetTempC: 68,
    targetPressureBar: 5.1,
    defaultVolumeLiters: 1800,
    stages: [
      {
        name: "1. Xả tráng nước sạch sơ bộ",
        description: "Bơm nước sạch áp lực cao tráng cặn thực phẩm trong bồn.",
        durationTicks: 8,
        motorOn: true,
        frequencyHz: 40,
        pumpOn: true,
        valvePercent: 50,
      },
      {
        name: "2. Tuần hoàn dung dịch rửa 68°C",
        description: "Tăng tốc độ tuần hoàn 50Hz làm sạch sinh học thành bồn & van.",
        durationTicks: 10,
        motorOn: true,
        frequencyHz: 50,
        pumpOn: true,
        valvePercent: 30,
      },
      {
        name: "3. Tráng trung hòa pH",
        description: "Mở Van 75% xả rửa trung hòa đảm bảo pH nước thải chuẩn QCVN.",
        durationTicks: 8,
        motorOn: true,
        frequencyHz: 36,
        pumpOn: true,
        valvePercent: 75,
      },
      {
        name: "4. Xả khô & Nghiệm thu vệ sinh",
        description: "Mở Van 100% thoát hết dung dịch, đưa dây chuyền về trạng thái sẵn sàng.",
        durationTicks: 8,
        motorOn: false,
        frequencyHz: 0,
        pumpOn: false,
        valvePercent: 100,
      },
    ],
  },
];

export function findRecipe(key: string): BatchRecipe | undefined {
  return BATCH_RECIPES.find((r) => r.recipeKey === key);
}
