export const DEFAULT_SUBJECTS = [
    {
        id: 'sub-toan',
        type: 'standard',
        name: 'Toán Học',
        description: 'Đại số, Giải tích & Hình học không gian THPT',
        icon: 'fa-calculator',
        color: 'indigo',
        defaultTime: 15,
        questions: [
            {
                id: 'q-toan-1',
                question: 'Đạo hàm của hàm số y = x³ - 3x² + 2 là:',
                options: ["y' = 3x² - 6x", "y' = 3x² - 3x", "y' = x² - 6x", "y' = 3x² - 6x + 2"],
                correctIndex: 0,
                explanation: "Áp dụng công thức (xⁿ)' = n.xⁿ⁻¹, ta có (x³)' = 3x², (-3x²)' = -6x và (2)' = 0."
            },
            {
                id: 'q-toan-2',
                question: 'Hàm số y = (2x - 1)/(x + 1) có đường tiệm cận ngang là:',
                options: ['y = -1', 'y = 2', 'x = -1', 'y = 1/2'],
                correctIndex: 1,
                explanation: 'Giới hạn của y khi x tiến tới vô cùng bằng tỷ số hệ số bậc cao nhất của tử và mẫu: 2/1 = 2.'
            },
            {
                id: 'q-toan-3',
                question: 'Giá trị cực tiểu của hàm số y = x³ - 3x + 2 bằng bao nhiêu?',
                options: ['4', '1', '0', '-1'],
                correctIndex: 2,
                explanation: "y' = 3x² - 3 = 0 ⇔ x = ±1. Tại x = 1 (điểm cực tiểu), giá trị cực tiểu y(1) = 1 - 3 + 2 = 0."
            },
            {
                id: 'q-toan-4',
                question: 'Tập nghiệm của bất phương trình log₂(x - 1) < 3 là:',
                options: ['(1; 9)', '(-∞; 9)', '(1; 7)', '(0; 9)'],
                correctIndex: 0,
                explanation: 'Điều kiện x > 1. Bất phương trình ⇔ x - 1 < 2³ = 8 ⇔ x < 9. Kết hợp điều kiện ta được (1; 9).'
            },
            {
                id: 'q-toan-5',
                question: 'Thể tích khối chóp có diện tích đáy B = 6 và chiều cao h = 4 bằng:',
                options: ['24', '12', '8', '10'],
                correctIndex: 2,
                explanation: 'Thể tích khối chóp V = (1/3).B.h = (1/3).6.4 = 8.'
            }
        ]
    },
    {
        id: 'sub-anh',
        type: 'standard',
        name: 'Tiếng Anh',
        description: 'Ngữ pháp, Từ vựng & Cấu trúc câu trọng tâm',
        icon: 'fa-language',
        color: 'emerald',
        defaultTime: 15,
        questions: [
            {
                id: 'q-anh-1',
                question: 'If I _____ you, I would accept that job offer immediately.',
                options: ['am', 'was', 'were', 'have been'],
                correctIndex: 2,
                explanation: 'Câu điều kiện loại 2 diễn tả giả định không có thật ở hiện tại, động từ "to be" chia là "were" cho tất cả các ngôi.'
            },
            {
                id: 'q-anh-2',
                question: 'By the time we arrived at the cinema, the film _____.',
                options: ['already started', 'had already started', 'has already started', 'was starting'],
                correctIndex: 1,
                explanation: 'Hành động xảy ra trước một hành động khác trong quá khứ (arrived) dùng thì Quá khứ hoàn thành (had + V3/ed).'
            },
            {
                id: 'q-anh-3',
                question: 'She is very interested _____ learning foreign languages.',
                options: ['on', 'at', 'in', 'with'],
                correctIndex: 2,
                explanation: 'Cấu trúc cố định: to be interested in + V-ing/Noun (quan tâm, thích thú điều gì).'
            },
            {
                id: 'q-anh-4',
                question: 'The man _____ is standing over there is my English teacher.',
                options: ['whom', 'which', 'who', 'whose'],
                correctIndex: 2,
                explanation: 'Đại từ quan hệ "who" thay thế cho danh từ chỉ người (The man) và làm chủ ngữ cho động từ "is standing".'
            },
            {
                id: 'q-anh-5',
                question: 'We should _____ plastic bags to protect the environment.',
                options: ['reduce', 'increase', 'produce', 'waste'],
                correctIndex: 0,
                explanation: '"Reduce" nghĩa là cắt giảm, phù hợp với ngữ cảnh giảm thiểu túi nilon để bảo vệ môi trường.'
            }
        ]
    },
    {
        id: 'sub-su',
        type: 'standard',
        name: 'Lịch Sử',
        description: 'Lịch sử Việt Nam & Lịch sử Thế giới hiện đại',
        icon: 'fa-landmark',
        color: 'amber',
        defaultTime: 15,
        questions: [
            {
                id: 'q-su-1',
                question: 'Chiến dịch Điện Biên Phủ năm 1954 diễn ra trong bao nhiêu ngày đêm?',
                options: ['54 ngày đêm', '56 ngày đêm', '60 ngày đêm', '12 ngày đêm'],
                correctIndex: 1,
                explanation: 'Chiến dịch Điện Biên Phủ bắt đầu từ ngày 13/3/1954 và kết thúc thắng lợi vào chiều 7/5/1954 (56 ngày đêm).'
            },
            {
                id: 'q-su-2',
                question: 'Hiệp định Giơ-ne-vơ về chấm dứt chiến tranh, lập lại hòa bình ở Đông Dương được ký kết vào ngày nào?',
                options: ['07/05/1954', '21/07/1954', '27/01/1973', '30/04/1975'],
                correctIndex: 1,
                explanation: 'Hiệp định Giơ-ne-vơ được ký kết vào ngày 21/7/1954, công nhận độc lập, chủ quyền và toàn vẹn lãnh thổ của Việt Nam.'
            },
            {
                id: 'q-su-3',
                question: 'Ai là người soạn thảo bản Tuyên ngôn Độc lập khai sinh ra nước Việt Nam Dân chủ Cộng hòa?',
                options: ['Trường Chinh', 'Phạm Văn Đồng', 'Hồ Chí Minh', 'Võ Nguyên Giáp'],
                correctIndex: 2,
                explanation: 'Chủ tịch Hồ Chí Minh soạn thảo và đọc bản Tuyên ngôn Độc lập tại Quảng trường Ba Đình ngày 2/9/1945.'
            },
            {
                id: 'q-su-4',
                question: 'Phong trào "Đồng khởi" (1959 - 1960) nổ ra tiêu biểu nhất ở tỉnh nào?',
                options: ['Bến Tre', 'Tây Ninh', 'Long An', 'Quảng Nam'],
                correctIndex: 0,
                explanation: 'Phong trào Đồng khởi nổ ra lẻ tẻ ở Vĩnh Thạnh, Bác Ái rồi bùng lên mạnh mẽ nhất ở Mỏ Cày (Bến Tre).'
            },
            {
                id: 'q-su-5',
                question: 'Hiệp hội các quốc gia Đông Nam Á (ASEAN) được thành lập vào năm nào?',
                options: ['1965', '1967', '1976', '1995'],
                correctIndex: 1,
                explanation: 'ASEAN được thành lập ngày 8/8/1967 tại Băng Cốc (Thái Lan) với 5 quốc gia sáng lập ban đầu.'
            }
        ]
    },
    {
        id: 'sub-tin',
        type: 'standard',
        name: 'Tin Học',
        description: 'Khoa học máy tính, Lập trình & Mạng máy tính',
        icon: 'fa-laptop-code',
        color: 'purple',
        defaultTime: 15,
        questions: [
            {
                id: 'q-tin-1',
                question: 'Trong HTML, thẻ nào được sử dụng để tạo một siêu liên kết (hyperlink)?',
                options: ['<link>', '<a>', '<href>', '<url>'],
                correctIndex: 1,
                explanation: 'Thẻ <a> (anchor) kết hợp với thuộc tính href dùng để tạo liên kết tới trang web hoặc tài nguyên khác.'
            },
            {
                id: 'q-tin-2',
                question: 'Độ phức tạp thời gian trung bình của thuật toán tìm kiếm nhị phân (Binary Search) là:',
                options: ['O(n)', 'O(n²)', 'O(log n)', 'O(1)'],
                correctIndex: 2,
                explanation: 'Mỗi bước tìm kiếm nhị phân chia đôi không gian tìm kiếm đã sắp xếp nên độ phức tạp là O(log₂n).'
            },
            {
                id: 'q-tin-3',
                question: 'Giao thức nào sau đây được dùng để truyền tải trang web bảo mật qua Internet?',
                options: ['FTP', 'SMTP', 'HTTPS', 'POP3'],
                correctIndex: 2,
                explanation: 'HTTPS (Hypertext Transfer Protocol Secure) là giao thức truyền tải siêu văn bản có mã hóa SSL/TLS.'
            },
            {
                id: 'q-tin-4',
                question: 'Trong hệ nhị phân, số thập phân 10 được biểu diễn là:',
                options: ['1010', '1100', '1001', '1110'],
                correctIndex: 0,
                explanation: '10 = 8 + 2 = 1×2³ + 0×2² + 1×2¹ + 0×2⁰ = 1010₂.'
            },
            {
                id: 'q-tin-5',
                question: 'Trong cơ sở dữ liệu quan hệ, khóa chính (Primary Key) có đặc điểm gì?',
                options: ['Có thể chứa giá trị NULL', 'Giá trị có thể trùng lặp', 'Xác định duy nhất mỗi bản ghi và không NULL', 'Chỉ được phép là kiểu số nguyên'],
                correctIndex: 2,
                explanation: 'Khóa chính dùng để định danh duy nhất từng bản ghi trong bảng nên bắt buộc không trùng lặp và không rỗng (NOT NULL).'
            }
        ]
    }
];

export const SUBJECT_COLORS = {
    indigo: { name: 'Chàm (Indigo)', bg: 'bg-indigo-100 dark:bg-indigo-900/40', text: 'text-indigo-600 dark:text-indigo-400', badge: 'bg-indigo-600' },
    emerald: { name: 'Xanh ngọc', bg: 'bg-emerald-100 dark:bg-emerald-900/40', text: 'text-emerald-600 dark:text-emerald-400', badge: 'bg-emerald-600' },
    amber: { name: 'Vàng cam', bg: 'bg-amber-100 dark:bg-amber-900/40', text: 'text-amber-600 dark:text-amber-400', badge: 'bg-amber-500' },
    purple: { name: 'Tím', bg: 'bg-purple-100 dark:bg-purple-900/40', text: 'text-purple-600 dark:text-purple-400', badge: 'bg-purple-600' },
    rose: { name: 'Đỏ hồng', bg: 'bg-rose-100 dark:bg-rose-900/40', text: 'text-rose-600 dark:text-rose-400', badge: 'bg-rose-600' },
    cyan: { name: 'Xanh lơ', bg: 'bg-cyan-100 dark:bg-cyan-900/40', text: 'text-cyan-600 dark:text-cyan-400', badge: 'bg-cyan-600' }
};

export const SUBJECT_ICONS = [
    'fa-book-open', 'fa-calculator', 'fa-language', 'fa-landmark', 'fa-laptop-code', 'fa-atom',
    'fa-flask', 'fa-earth-asia', 'fa-scale-balanced', 'fa-stethoscope', 'fa-briefcase', 'fa-music'
];
