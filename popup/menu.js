//chrome.runtime.connect({ name: "googleautoformfillerPopup" });
window.onload = function() {
    document.getElementById("addRowBtn").addEventListener("click", () => AddNewEntry());
    document.getElementById("getAllBtn").addEventListener("click", () => GetAllQuestions());
    document.getElementById("clearAllBtn").addEventListener("click", () => ClearAll());
    document.getElementById("donate-btn").addEventListener("click", () => window.open("https://buymeacoffee.com/muratserhatalperen", "_blank"));
    document.getElementById("share-btn").addEventListener("click", () => window.open("https://github.com/muratalperen/GoogleFormsAutoFiller", "_blank"));
    document.getElementById("info-btn").addEventListener("click", () => window.open("https://github.com/muratalperen/GoogleFormsAutoFiller/blob/master/Readme.md", "_blank"));

    DisplayData();
}


/**
 * Adds a new row to the form using the template
 * @param {String} key Key data
 * @param {String} val Value data
 */
function AddNewEntry(key = "", val = "") {
    const template = document.getElementById("formRowTemplate");
    const formElement = document.getElementById("formData");

    // Clone the template content
    const newRow = template.content.cloneNode(true);

    const inputs = newRow.querySelectorAll("input");
    inputs[0].value = key;
    inputs[1].value = val;
    inputs[0].addEventListener("change", SaveData);
    inputs[1].addEventListener("change", SaveData);

    // Add remove functionality to the button
    const removeButton = newRow.querySelector(".remove-btn");
    removeButton.addEventListener("click", () => {
        removeButton.parentElement.remove();
        SaveData();
    });

    // Append the new row to the form
    formElement.appendChild(newRow);
    SaveData();
}


/**
* Saves the data on table to chrome storage
*/
function SaveData() {
    const rows = document.querySelectorAll('.form-row'); // Select all form rows
    const formData = {};

    rows.forEach(row => {
        const keyInput = row.querySelector('input[name="key[]"]');
        const valueInput = row.querySelector('input[name="value[]"]');

        // If both key and value inputs have values, save them
        if (keyInput.value.trim() && valueInput.value.trim()) {
            formData[keyInput.value.trim()] = valueInput.value.trim();
        }
    });

    // Save data and fill the forms
    chrome.storage.sync.set({ "formData": formData }, FillGoogleForms);
}

/**
 * Displays the data on the table
 */
function DisplayData() {
    chrome.storage.sync.get("formData", function(result) {
        const formData = result["formData"];
        console.log("formData");
        if (objectIsEmpty(formData)) {
            AddNewEntry(); // Add an empty row if there is no data
        } else {
            for (key in formData) {
                AddNewEntry(key, formData[key]);
            }
        }
    });
}


/**
 * Fills the google forms with the data
 */
function FillGoogleForms() {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        chrome.tabs.sendMessage(tabs[0].id, { action: 'FillGoogleForms' }, (response) => {
          //console.log(response.status);
        });
    });
}

function GetAllQuestions() {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (!tabs || !tabs[0]) return;
        chrome.tabs.sendMessage(tabs[0].id, { action: 'GetAllQuestions' }, (response) => {
            if (chrome.runtime.lastError) {
                console.error("Could not send message:", chrome.runtime.lastError.message);
                return;
            }
            if (response && response.questionsData) {
                const existingRows = Array.from(document.querySelectorAll('.form-row'));

                response.questionsData.forEach(q => {
                    let randomAnswer = "";
                    if (q.options && q.options.length > 0) {
                        const randomIndex = Math.floor(Math.random() * q.options.length);
                        randomAnswer = q.options[randomIndex];
                    }

                    // Tìm xem câu hỏi này đã có trong danh sách chưa
                    const existingRow = existingRows.find(row => {
                        const keyInput = row.querySelector('input[name="key[]"]');
                        return keyInput && keyInput.value.trim() === q.title;
                    });

                    if (existingRow) {
                        // Nếu có rồi thì chỉ cập nhật lại giá trị đáp án ngẫu nhiên mới
                        const valInput = existingRow.querySelector('input[name="value[]"]');
                        if (valInput) {
                            valInput.value = randomAnswer;
                            valInput.dispatchEvent(new Event('change'));
                        }
                    } else {
                        // Nếu chưa có thì thêm dòng mới
                        AddNewEntry(q.title, randomAnswer);
                    }
                });
            } else if (response && response.questions) {
                response.questions.forEach(q => {
                    AddNewEntry(q, "");
                });
            }
        });
    });
}


function ClearAll() {
    // Xóa tất cả các dòng trên giao diện (trừ template)
    const formElement = document.getElementById("formData");
    const rows = formElement.querySelectorAll('.form-row');
    rows.forEach(row => row.remove());
    
    // Xóa dữ liệu trong storage
    chrome.storage.sync.remove("formData", () => {
        // Sau khi xóa xong, thêm lại 1 dòng trống mặc định
        AddNewEntry();
    });
}


/**
* Checks if parameter object is empty, null etc.
* @param    {String} object  Object to be checked
* @return   {String}         Is empty
*/
function objectIsEmpty(object) {
    var isEmpty = false;
    
    if (!object || JSON.stringify(object) == JSON.stringify({})) {
        isEmpty = true;
    }

    return isEmpty;
}