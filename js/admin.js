(function () {
  "use strict";

  const WORKER_URL = "https://local-business-api.zeitounli.workers.dev";

  const status = document.getElementById("admin-status");
  const results = document.getElementById("place-results");
  const businessForm = document.getElementById("business-form");
  const fetchForm = document.getElementById("places-form");

  function message(key, values) {
    return Object.keys(values || {}).reduce(function (text, name) {
      return text.replace("{" + name + "}", values[name]);
    }, I18N.t(key));
  }

  function setStatus(key, values, isError) {
    status.textContent = message(key, values);
    status.hidden = false;
    status.setAttribute("role", isError ? "alert" : "status");
  }

  async function api(path, payload) {
    const token = document.getElementById("admin-token").value.trim();
    let response;

    try {
      response = await fetch(WORKER_URL + path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + token
        },
        body: JSON.stringify(payload)
      });
    } catch (networkError) {
      throw new Error("خطای شبکه یا اتصال به Worker: " + networkError.message);
    }

    let result = null;
    try {
      result = await response.json();
    } catch (parseError) {
      throw new Error("پاسخ Worker قابل خواندن نبود (HTTP " + response.status + ")");
    }

    if (!response.ok) {
      throw new Error(
        (result && result.error) ? result.error : ("HTTP " + response.status)
      );
    }

    return result;
  }

  function formValue(name) {
    return businessForm.elements.namedItem(name).value.trim();
  }

  const CATEGORY_FA = {
    "Barbershop": "آرایشگاه",
    "Auto Repair": "تعمیرگاه خودرو",
    "Café": "کافه",
    "Restaurant": "رستوران"
  };

  businessForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    status.hidden = true;

    if (WORKER_URL.includes("YOUR_ACCOUNT")) {
      setStatus("adminWorkerUrl", null, true);
      return;
    }

    const tags = formValue("tags")
      .split(",")
      .map(function (tag) { return tag.trim(); })
      .filter(Boolean);

    const categoryEn = formValue("category");
    const categoryFa = CATEGORY_FA[categoryEn] || categoryEn;

    const payload = {
      city: { fa: formValue("city_fa"), en: formValue("city_en") },
      phone: formValue("phone"),
      rating: Number(formValue("rating") || 0),
      tags: tags,
      fa: {
        name: formValue("name_fa"),
        category: categoryFa,
        address: formValue("address_fa"),
        description: formValue("description_fa"),
        tags: tags
      },
      en: {
        name: formValue("name_en"),
        category: categoryEn,
        address: formValue("address_en"),
        description: formValue("description_en"),
        tags: tags
      }
    };

    setStatus("adminSubmitting");
    try {
      const result = await api("/api/businesses/add", payload);
      setStatus("adminAdded", { id: result.id });
      businessForm.reset();
    } catch (error) {
      setStatus("adminError", { message: error.message }, true);
    }
  });

  function usePlace(business) {
    const categoryEn = business.en.category || business.fa.category || "";
    const categoryFa = CATEGORY_FA[categoryEn] || business.fa.category || categoryEn;

    businessForm.elements.namedItem("name_fa").value = business.fa.name;
    businessForm.elements.namedItem("name_en").value = business.en.name;
    businessForm.elements.namedItem("category").value = categoryEn;
    businessForm.elements.namedItem("city_fa").value = business.city.fa;
    businessForm.elements.namedItem("city_en").value = business.city.en;
    businessForm.elements.namedItem("address_fa").value = business.fa.address;
    businessForm.elements.namedItem("address_en").value = business.en.address;
    businessForm.elements.namedItem("phone").value = business.phone || "";
    businessForm.elements.namedItem("rating").value = business.rating || "";
    window.scrollTo({
      top: businessForm.getBoundingClientRect().top + window.scrollY - 20,
      behavior: "smooth"
    });
  }

  fetchForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    status.hidden = true;
    results.replaceChildren();

    if (WORKER_URL.includes("YOUR_ACCOUNT")) {
      setStatus("adminWorkerUrl", null, true);
      return;
    }

    setStatus("adminFetching");
    try {
      const data = new FormData(fetchForm);
      const source = String(data.get("source") || "osm").trim();
      const result = await api("/api/businesses/fetch", {
        query: String(data.get("query") || "").trim(),
        city: String(data.get("city") || "").trim(),
        source: source
      });

      if (!result.businesses || !result.businesses.length) {
        setStatus("adminNoPlaces");
        return;
      }

      setStatus("adminFetched", { count: result.businesses.length });

      result.businesses.forEach(function (business) {
        const item = document.createElement("article");
        item.className = "not-found-card";

        const title = document.createElement("h3");
        title.textContent = business.en.name;

        const details = document.createElement("p");
        details.textContent = business.en.category + " · " + business.en.address;

        const button = document.createElement("button");
        button.type = "button";
        button.className = "button button-outline";
        button.textContent = I18N.t("adminUsePlace");
        button.addEventListener("click", function () { usePlace(business); });

        item.append(title, details, button);
        results.append(item);
      });
    } catch (error) {
      setStatus("adminError", { message: error.message }, true);
    }
  });
})();
