document.addEventListener("DOMContentLoaded", () => {
	const applyBtn = document.getElementById("applyBtn");
	const cookieInput = document.getElementById("cookieInput");
	const statusDiv = document.getElementById("status");
	const cookieTypeSelect = document.getElementById("cookieType");

	cookieTypeSelect.addEventListener("change", (e) => {
		if (e.target.value === "base") {
			cookieInput.placeholder = '{"site":"https://example.com","cookies":"abc=xyz;"}';
		} else {
			cookieInput.placeholder = '[\n  {\n    "domain": "github.com",\n    "name": "_gh_sess",\n    "value": "value",\n    "path": "/",\n    "secure": true\n  }\n]';
		}
	});

	applyBtn.addEventListener("click", async () => {
		statusDiv.textContent = "";
		const rawData = cookieInput.value.trim();

		if (!rawData) {
			showStatus("Vui lòng nhập JSON data.", "var(--danger)");
			return;
		}

		try {
			const parsedData = JSON.parse(rawData);
			const cookieType = cookieTypeSelect.value;
			
			let addedCount = 0;
			let replacedCount = 0;
			let targetSiteUrl = null;

			if (cookieType === "base") {
				const siteUrl = parsedData.site;
				const cookiesString = parsedData.cookies;

				if (!siteUrl || typeof cookiesString === "undefined") {
					throw new Error('Định dạng không hợp lệ: thiếu "site" hoặc "cookies".');
				}
				
				targetSiteUrl = siteUrl;

				const parsedCookieObjects = cookiesString
					.split(";")
					.filter((cookie) => cookie.trim() !== "")
					.map((cookie) => {
						const [name, ...rest] = cookie.split("=");
						return {
							name: name.trim(),
							value: rest.join("=").trim(),
						};
					});

				const hostname = new URL(siteUrl).hostname;

				for (const cookieObj of parsedCookieObjects) {
					const currentCookie = await chrome.cookies.get({
						url: siteUrl,
						name: cookieObj.name,
					});

					if (currentCookie) {
						console.log(`Replacing existing cookie: ${cookieObj.name}`);
						replacedCount++;
						await chrome.cookies.remove({
							url: siteUrl,
							name: cookieObj.name,
						});
					} else {
						console.log(`Adding new cookie: ${cookieObj.name}`);
						addedCount++;
					}

					const setDetails = {
						url: siteUrl,
						name: cookieObj.name,
						value: cookieObj.value,
						domain: hostname,
						secure: true,
						path: "/",
					};
					
					if (cookieObj.name.startsWith("__Host-")) {
						delete setDetails.domain;
					}

					try {
						const newCookie = await chrome.cookies.set(setDetails);
						console.log(`Successfully set cookie (${cookieObj.name}):`, newCookie);
					} catch (err) {
						console.error(`Lỗi khi set cookie (${cookieObj.name}):`, err);
					}
				}
			} 
			else if (cookieType === "browser") {
				if (!Array.isArray(parsedData)) {
					throw new Error("Định dạng không hợp lệ: JSON phải là một mảng [] chứa các đối tượng cookie.");
				}

				for (const cookie of parsedData) {
					if (!cookie.name || !cookie.domain) {
						console.warn("Skipping invalid cookie object (missing name or domain):", cookie);
						continue;
					}

					const protocol = cookie.secure ? "https://" : "http://";
					
					const cleanDomain = cookie.domain.startsWith(".") ? cookie.domain.substring(1) : cookie.domain;
					
					const path = cookie.path || "/";
					const url = `${protocol}${cleanDomain}${path}`;
					
					if (!targetSiteUrl || targetSiteUrl === "http:///") {
						targetSiteUrl = `${protocol}${cleanDomain}/`;
					}

					const currentCookie = await chrome.cookies.get({
						url: url,
						name: cookie.name,
					});

					if (currentCookie) {
						console.log(`Replacing existing cookie: ${cookie.name}`);
						replacedCount++;
						await chrome.cookies.remove({
							url: url,
							name: cookie.name,
						});
					} else {
						console.log(`Adding new cookie: ${cookie.name}`);
						addedCount++;
					}

					const setDetails = {
						url: url,
						name: cookie.name,
						value: cookie.value || "",
					};

					if (typeof cookie.domain === "string" && !cookie.name.startsWith("__Host-")) {
						setDetails.domain = cookie.domain;
					}
					
					if (typeof cookie.path === "string") {
						setDetails.path = cookie.path;
					}
					
					if (cookie.name.startsWith("__Host-")) {
						setDetails.path = "/";
					}

					if (typeof cookie.secure === "boolean") {
						setDetails.secure = cookie.secure;
					}
					
					if (cookie.name.startsWith("__Host-") || cookie.name.startsWith("__Secure-")) {
						setDetails.secure = true;
					}
					
					if (typeof cookie.httpOnly === "boolean") setDetails.httpOnly = cookie.httpOnly;
					if (typeof cookie.sameSite === "string") setDetails.sameSite = cookie.sameSite;
					if (typeof cookie.expirationDate === "number") setDetails.expirationDate = cookie.expirationDate;
					if (typeof cookie.storeId === "string") setDetails.storeId = cookie.storeId;

					try {
						const newCookie = await chrome.cookies.set(setDetails);
						console.log(`Successfully set cookie (${cookie.name}):`, newCookie);
					} catch (err) {
						console.warn(`Không thể set cookie (${cookie.name}), bỏ qua...`, err);
					}
				}
			}

			showStatus(
				`Thành công! Đã thêm mới ${addedCount}, ghi đè ${replacedCount} cookies.`,
				"var(--success)", 
			);
			
			// Open the target site derived from the cookie metadata
			if (targetSiteUrl) {
				chrome.tabs.create({ url: targetSiteUrl });
			}
		} catch (e) {
			console.error(e);
			showStatus("Lỗi: " + e.message, "var(--danger)");
		}
	});

	function showStatus(message, color) {
		statusDiv.textContent = message;
		statusDiv.style.color = color;
	}
});
