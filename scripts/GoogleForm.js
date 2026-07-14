// import { Handlers } from './Handlers.js';
const Handlers = {
    text: {
        selector: "input[type='text'], input[type='email'], input[type='number'], input[type='tel'], input[type='url']",
        fill: (element, answer) => {
            // Kiểm tra xem input này có nằm trong câu hỏi trắc nghiệm (radio group) không
            const listitem = element.closest("div[role='listitem']");
            if (listitem) {
                const radios = Array.from(listitem.querySelectorAll("div[role='radio']"));
                if (radios.length > 0) {
                    // Kiểm tra xem câu trả lời có khớp với một tùy chọn radio có sẵn nào không
                    const isExactMatch = radios.some(r => {
                        const val = r.getAttribute("data-value");
                        return val && val.trim().toLowerCase() === answer.trim().toLowerCase();
                    });

                    // Nếu đáp án trùng với một tùy chọn có sẵn, thì không điền vào ô "Mục khác"
                    if (isExactMatch) return;
                }
            }

            if (element.value !== answer) {
                element.value = answer;
                element.dispatchEvent(new Event('input', { bubbles: true }));
                element.dispatchEvent(new Event('change', { bubbles: true }));
            }
        }
    },
    textarea: {
        selector: "textarea",
        fill: (element, answer) => {
            if (element.value !== answer) {
                element.value = answer;
                element.dispatchEvent(new Event('input', { bubbles: true }));
                element.dispatchEvent(new Event('change', { bubbles: true }));
            }
        }
    },
    radio: {
        selector: "div[role='radiogroup']",
        fill: (element, answer) => {
            // Tìm tất cả các lựa chọn bên trong nhóm radio
            const options = element.querySelectorAll("div[role='radio']");
            options.forEach(option => {
                const value = option.getAttribute("data-value");
                // So sánh giá trị lựa chọn với câu trả lời (bỏ qua hoa thường và khoảng trắng thừa)
                if (value && value.trim().toLowerCase() === answer.trim().toLowerCase()) {
                    // Chỉ click nếu nó chưa được chọn (tránh việc toggle bật/tắt liên tục)
                    if (option.getAttribute("aria-checked") !== "true") {
                        option.click();
                    }
                }
            });
        }
    }
};


// import { GetBestMatch } from './LevenshteinSimilarity.js';
const threshold = 79; // TODO: Not calculated best treshold.

/**
* Find best match for the title over the threshold
* TODO: make formData to more generic data type
*/
function findBestMatch(title, formData) {
    let bestMatch = null;
    let bestScore = 0;

    for (const key in formData) {
        const score = CalculateSimilarity(title.trim().toLowerCase(), key.trim().toLowerCase());
        if (score > threshold && score > bestScore) {
            bestScore = score;
            bestMatch = key;
        }
    }

    return bestMatch;
}

/**
* Calculate similarity percent
*/
function CalculateSimilarity(a, b) {
    const distance = levenshteinDistance(a, b);
    const maxLength = Math.max(a.length, b.length);
    return (1 - distance / maxLength) * 100;
}


/**
* Find levenshtein Distance of two string
* TODO: Might optimizing or caching needed. O(n * m)
*/
function levenshteinDistance(a, b) {
    const dp = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));

    for (let i = 0; i <= a.length; i++) dp[i][0] = i;
    for (let j = 0; j <= b.length; j++) dp[0][j] = j;

    for (let i = 1; i <= a.length; i++) {
        for (let j = 1; j <= b.length; j++) {
            if (a[i - 1] === b[j - 1]) {
                dp[i][j] = dp[i - 1][j - 1];
            } else {
                dp[i][j] = Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]) + 1;
            }
        }
    }

    return dp[a.length][b.length];
}

const GetBestMatch = findBestMatch;


// GoogleForm.js script beginning
let form;

/**
* Fills inputs on forms page with the data
*/
function FillGoogleForms() {
    chrome.storage.sync.get("formData", (result) => {
        if (!result["formData"]) {
            console.log("No form data found in storage.");
            return;
        }
        OnDataFetch(result["formData"]);
    });

    function OnDataFetch(formData) {
        Object.values(Handlers).forEach(handler => {
            const fields = form.querySelectorAll(handler.selector);
            fields.forEach(field => {
                const formTitleElement = field.closest("div[role='listitem']")?.querySelector("div[role='heading']");
                if (!formTitleElement || !formTitleElement.firstChild) return;

                const mainTitle = formTitleElement.firstChild.textContent.trim();
                let formTitle = mainTitle;

                // Xử lý Lưới trắc nghiệm (nhiều radiogroup trong 1 câu hỏi)
                if (field.getAttribute("role") === "radiogroup") {
                    const allGroups = field.closest("div[role='listitem']").querySelectorAll("div[role='radiogroup']");
                    if (allGroups.length > 1) {
                        const index = Array.from(allGroups).indexOf(field);
                        const rowLabel = field.getAttribute("aria-label") || `Hàng ${index + 1}`;
                        formTitle = `${mainTitle} [${rowLabel}]`;
                    }
                }

                const bestMatch = GetBestMatch(formTitle, formData);
                if (bestMatch) {
                    const answer = formData[bestMatch];
                    handler.fill(field, answer);
                } else if (formTitle !== mainTitle) {
                    const bestMatchMain = GetBestMatch(mainTitle, formData);
                    if (bestMatchMain) {
                        const answer = formData[bestMatchMain];
                        handler.fill(field, answer);
                    }
                }
            });
        });
    }
}

/**
* Observe the form changes and refill the form
*/
function ObserveFormChanges() {
    const observer = new MutationObserver((mutationsList) => {
        for (const mutation of mutationsList) {
            if (mutation.type === "childList") {
                FillGoogleForms();
            }
        }
    });

    observer.observe(form, {
        childList: true,
        subtree: true,
    });
}

function OnPageLoad() {
    form = document.querySelector("form");
    if (!form) {
        console.error("Form couldn't found. GoogleAutoFormFiller exiting...");
    } else {
        FillGoogleForms();
        ObserveFormChanges();
    }
}

if (document.readyState == 'complete') {
    OnPageLoad();
} else {
    window.onload = () => OnPageLoad();
}

// Add listener for popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'FillGoogleForms') {
        FillGoogleForms();
        sendResponse({ status: 'Function executed' });
    } else if (message.action === 'GetAllQuestions') {
        const questionsData = Array.from(document.querySelectorAll("div[role='listitem']")).flatMap(item => {
            const heading = item.querySelector("div[role='heading']");
            if (!heading) return [];

            // Bỏ qua các mục không phải câu hỏi (vd: tiêu đề phần) bằng cách kiểm tra xem có ô nhập liệu không
            const isFillable = item.querySelector("input:not([type='hidden']), textarea, div[role='radiogroup'], div[role='listbox'], div[role='group']");
            if (!isFillable) return [];

            const title = heading.textContent.trim();
            if (title === "") return [];

            const radiogroups = Array.from(item.querySelectorAll("div[role='radiogroup']"));
            if (radiogroups.length > 1) {
                // Lưới trắc nghiệm (nhiều hàng)
                return radiogroups.map((rg, index) => {
                    const rowLabel = rg.getAttribute("aria-label") || `Hàng ${index + 1}`;
                    const rowTitle = `${title} [${rowLabel}]`;
                    const radios = Array.from(rg.querySelectorAll("div[role='radio']"));
                    const options = radios.map(r => r.getAttribute("data-value"))
                                          .filter(v => v && v !== "__other_option__" && v.trim().toLowerCase() !== "khác");
                    return { title: rowTitle, options };
                });
            } else {
                // Câu hỏi thông thường
                const radios = Array.from(item.querySelectorAll("div[role='radio']"));
                const options = radios.map(r => r.getAttribute("data-value"))
                                      .filter(v => v && v !== "__other_option__" && v.trim().toLowerCase() !== "khác");
                return [{ title, options }];
            }
        });

        // Filter duplicates by title
        const unique = [];
        const seen = new Set();
        for (const q of questionsData) {
            if (!seen.has(q.title)) {
                seen.add(q.title);
                unique.push(q);
            }
        }
        sendResponse({ questionsData: unique });
    }
});
