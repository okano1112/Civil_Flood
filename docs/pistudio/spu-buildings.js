(() => {
  const facilities = 'https://building.spu.ac.th/page.cfm?categoryID=CAT0000009&mode=Category&parentID=CAT0000002';
  const earlierPlan = 'https://www.spu.ac.th/uploads/contents/20210207183429.pdf#page=356';

  // Percentage anchors refer to the two local illustrated backgrounds, not surveyed coordinates.
  window.spuBuildings = [
    {
      id: '1', label: 'อาคาร 1', name: 'อาคาร ดร.สุข พุคยาภรณ์',
      description: 'อาคารด้านหน้าวิทยาเขต อยู่ถัดจากอาคาร 11 ทางด้านถนนพหลโยธิน', officialUrl: facilities,
      topdown: { x: 45.5, y: 77, zoom: 2.6 }, angled: { x: 26, y: 34, zoom: 2.3 },
    },
    {
      id: '2', label: 'อาคาร 2', name: 'อาคาร 2',
      description: 'อาคารแนวยาวติดถนนพหลโยธิน เป็นที่ตั้งของสำนักงานอาคารสถานที่', officialUrl: facilities,
      topdown: { x: 60.3, y: 84.4, zoom: 2.6 }, angled: { x: 32, y: 60, zoom: 2.6 },
    },
    {
      id: '3', label: 'อาคาร 3', name: 'อาคารอเนกประสงค์',
      description: 'อาคารจัดกิจกรรมอยู่ถัดจากอาคาร 4 ทางด้านขวาของผัง', officialUrl: earlierPlan,
      topdown: { x: 91, y: 53.8, zoom: 2.9 }, angled: { x: 67.5, y: 71.3, zoom: 2.8 },
    },
    {
      id: '4', label: 'อาคาร 4', name: 'อาคาร 4',
      description: 'อาคารระหว่างอาคารอเนกประสงค์กับศูนย์อาหาร 1 มีห้องพยาบาลที่ชั้น 1 ตามผังนักศึกษา', officialUrl: facilities,
      topdown: { x: 86, y: 56.8, zoom: 2.9 }, angled: { x: 63.2, y: 63.5, zoom: 2.8 },
    },
    {
      id: '5', label: 'อาคาร 5', name: 'อาคารสยามบรมราชกุมารี',
      description: 'อาคารเรียนด้านขวาของผัง อยู่ระหว่างอาคาร 9 กับลานด้านหน้าวิทยาเขต', officialUrl: facilities,
      topdown: { x: 72.2, y: 47, zoom: 2.4 }, angled: { x: 56.4, y: 34, zoom: 2.15 },
    },
    {
      id: '6', label: 'อาคาร 6', name: 'อาคารวิศวกรรมศาสตร์',
      description: 'อาคารที่มุมด้านในสุดของผัง ถัดจากอาคาร 9 ไปทางฝั่งศูนย์อาหาร 1', officialUrl: facilities,
      topdown: { x: 77, y: 16, zoom: 2.6 }, angled: { x: 68.7, y: 40.3, zoom: 2.6 },
    },
    {
      id: '7', label: 'อาคาร 7', name: 'ศูนย์อาหาร 1',
      description: 'ศูนย์อาหารข้างอาคาร 4 และอยู่ถัดจากอาคาร 6 ตามผังวิทยาเขต', officialUrl: facilities,
      topdown: { x: 84.5, y: 36.7, zoom: 2.7 }, angled: { x: 67.5, y: 59.3, zoom: 2.65 },
    },
    {
      id: '8', label: 'อาคาร 8', name: 'อาคารสำนักงานกลาง',
      description: 'หมุดจากผัง SPU ฉบับเดิม อยู่บริเวณระหว่างอาคาร 11 กับอาคาร 10 ภาพซูมใช้ดูบริเวณโดยรอบ', officialUrl: earlierPlan,
      topdown: null, angled: { x: 38.8, y: 36.5, zoom: 2.85 }, historical: true,
    },
    {
      id: '9', label: 'อาคาร 9', name: 'อาคาร 30 ปี ศรีปทุม',
      description: 'อาคารด้านในตรงข้ามอาคาร 5 ใกล้อาคาร 6 และศูนย์มีเดีย', officialUrl: facilities,
      topdown: { x: 67, y: 27, zoom: 2.4 }, angled: { x: 59.2, y: 25.5, zoom: 2.4 },
    },
    {
      id: '10', label: 'อาคาร 10', name: 'อาคารกิจกรรมนักศึกษา',
      description: 'เป็นที่ตั้งของศูนย์อาหาร 2 และหน่วยงานกิจการนักศึกษา อยู่ระหว่างอาคาร 8 กับอาคาร 9', officialUrl: facilities,
      topdown: { x: 53.3, y: 35.3, zoom: 2.6 }, angled: { x: 45.5, y: 32.3, zoom: 2.55 },
    },
    {
      id: '11', label: 'อาคาร 11', name: 'อาคาร 40 ปี ศรีปทุม',
      description: 'อาคารด้านหน้าวิทยาเขตใกล้สถานีบางบัว ภาพซูมแสดงฉากน้ำขังและตะแกรงระบายน้ำแบบจำลอง',
      officialUrl: 'https://building.spu.ac.th/page.cfm?categoryID=CAT0000077&mode=Category&parentID=CAT0000073',
      topdown: { x: 27.2, y: 70.5, zoom: 2.1 }, angled: { x: 23, y: 16.2, zoom: 2.1 },
      detailedImage: 'spu-building11-dry-1024x600.png',
    },
    {
      id: '12', label: 'อาคาร 12', name: 'อาคารศูนย์มีเดีย',
      description: 'ศูนย์มีเดียอยู่ด้านหลังอาคาร 9 หมุดอ้างอิงผัง SPU ฉบับเดิม ภาพซูมใช้ดูบริเวณด้านหลังอาคาร 9',
      officialUrl: 'https://mediacenter.spu.ac.th/page.cfm?categoryID=CAT0000058&mode=Category&parentID=CAT0000057',
      topdown: null, angled: { x: 61.1, y: 21.2, zoom: 2.65 }, historical: true,
    },
    {
      id: 'dspace', label: 'SPU Dspace', name: 'อาคาร SPU Dspace',
      description: 'พื้นที่เรียนและเวิร์กช็อปด้านการออกแบบและดิจิทัลมีเดีย ใกล้ BTS กรมทหารราบที่ 11 แยกจากผังหลักบริเวณสถานีบางบัว',
      officialUrl: 'https://www.spu.ac.th/sdgs/archives/1761',
      topdown: null, angled: null, detailedImage: 'spu-dspace-1024x600.png', offCampus: true,
    },
  ];
})();
