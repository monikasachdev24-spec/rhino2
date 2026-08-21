"use strict";


const loginPanel =
    document.querySelector(
        "#admin-login-panel"
    );


const dashboard =
    document.querySelector(
        "#admin-dashboard"
    );


const loginForm =
    document.querySelector(
        "#admin-login-form"
    );


const loginStatus =
    document.querySelector(
        "#admin-login-status"
    );


const logoutButton =
    document.querySelector(
        "#admin-logout-button"
    );


const inquiryList =
    document.querySelector(
        "#admin-inquiry-list"
    );


const loadingMessage =
    document.querySelector(
        "#admin-loading"
    );


const inquiryCount =
    document.querySelector(
        "#admin-count"
    );


const statNew =
    document.querySelector(
        "#stat-new"
    );


const statContacted =
    document.querySelector(
        "#stat-contacted"
    );


const statClosed =
    document.querySelector(
        "#stat-closed"
    );


function setLoginStatus(
    message,
    className = ""
) {


    if (
        !loginStatus
    ) {
        return;
    }


    loginStatus.textContent =
        message;


    loginStatus.classList.remove(
        "is-success",
        "is-error"
    );


    if (
        className
    ) {

        loginStatus.classList.add(
            className
        );

    }


}


async function apiRequest(
    url,
    options = {}
) {


    const response =
        await fetch(
            url,
            {

                credentials:
                    "same-origin",

                headers: {

                    "Content-Type":
                        "application/json",

                    ...(
                        options.headers ||
                        {}
                    )

                },

                ...options

            }
        );


    let data = {};


    try {

        data =
            await response.json();

    } catch (error) {

        data = {};

    }


    if (
        !response.ok
    ) {


        const requestError =
            new Error(
                data.message ||
                "The request could not be completed."
            );


        requestError.status =
            response.status;


        throw requestError;


    }


    return data;


}


function showLogin() {


    if (
        loginPanel
    ) {

        loginPanel.hidden =
            false;

    }


    if (
        dashboard
    ) {

        dashboard.hidden =
            true;

    }


    if (
        logoutButton
    ) {

        logoutButton.hidden =
            true;

    }


    if (
        loginForm
    ) {

        loginForm.reset();

    }


    setLoginStatus("");


}


function showDashboard() {


    if (
        loginPanel
    ) {

        loginPanel.hidden =
            true;

    }


    if (
        dashboard
    ) {

        dashboard.hidden =
            false;

    }


    if (
        logoutButton
    ) {

        logoutButton.hidden =
            false;

    }


}


function formatDate(value) {


    const date =
        new Date(
            value
        );


    if (
        Number.isNaN(
            date.getTime()
        )
    ) {

        return "";

    }


    return new Intl.DateTimeFormat(
        undefined,
        {

            dateStyle:
                "medium",

            timeStyle:
                "short"

        }
    ).format(
        date
    );


}


function makePhoneHref(phone) {


    return (
        "tel:" +
        String(phone)
            .replace(
                /[^0-9+]/g,
                ""
            )
    );


}


function updateStats(
    inquiries
) {


    const totals = {

        new:
            0,

        contacted:
            0,

        closed:
            0

    };


    inquiries.forEach(
        (inquiry) => {


            if (
                Object.prototype.hasOwnProperty.call(
                    totals,
                    inquiry.status
                )
            ) {

                totals[
                    inquiry.status
                ] += 1;

            }


        }
    );


    if (
        inquiryCount
    ) {

        inquiryCount.textContent =
            `${inquiries.length} ${
                inquiries.length === 1
                    ? "inquiry"
                    : "inquiries"
            }`;

    }


    if (
        statNew
    ) {

        statNew.textContent =
            String(
                totals.new
            );

    }


    if (
        statContacted
    ) {

        statContacted.textContent =
            String(
                totals.contacted
            );

    }


    if (
        statClosed
    ) {

        statClosed.textContent =
            String(
                totals.closed
            );

    }


}


function createActionButton(
    label,
    className = ""
) {


    const button =
        document.createElement(
            "button"
        );


    button.type =
        "button";


    button.className =
        `admin-small-button ${className}`
            .trim();


    button.textContent =
        label;


    return button;


}


function renderInquiries(
    inquiries
) {


    if (
        !inquiryList
    ) {
        return;
    }


    inquiryList.replaceChildren();


    updateStats(
        inquiries
    );


    if (
        inquiries.length === 0
    ) {


        const empty =
            document.createElement(
                "div"
            );


        empty.className =
            "admin-empty";


        const heading =
            document.createElement(
                "h2"
            );


        heading.textContent =
            "No inquiries yet";


        const paragraph =
            document.createElement(
                "p"
            );


        paragraph.textContent =
            "New website inquiries will appear here automatically.";


        empty.append(
            heading,
            paragraph
        );


        inquiryList.append(
            empty
        );


        return;


    }


    inquiries.forEach(
        (inquiry) => {


            const card =
                document.createElement(
                    "article"
                );


            card.className =
                "admin-inquiry-card";


            card.dataset.inquiryId =
                String(
                    inquiry.id
                );


            const meta =
                document.createElement(
                    "div"
                );


            meta.className =
                "admin-inquiry-meta";


            const badge =
                document.createElement(
                    "span"
                );


            badge.className =
                "admin-status-badge";


            badge.dataset.status =
                inquiry.status;


            badge.textContent =
                inquiry.status;


            const name =
                document.createElement(
                    "h2"
                );


            name.textContent =
                inquiry.name;


            const phone =
                document.createElement(
                    "a"
                );


            phone.className =
                "admin-phone";


            phone.href =
                makePhoneHref(
                    inquiry.phone
                );


            phone.textContent =
                inquiry.phone;


            const date =
                document.createElement(
                    "span"
                );


            date.className =
                "admin-date";


            date.textContent =
                formatDate(
                    inquiry.createdAt
                );


            meta.append(
                badge,
                name,
                phone,
                date
            );


            const messageWrap =
                document.createElement(
                    "div"
                );


            messageWrap.className =
                "admin-inquiry-message";


            const message =
                document.createElement(
                    "p"
                );


            message.textContent =
                inquiry.message;


            messageWrap.append(
                message
            );


            const actions =
                document.createElement(
                    "div"
                );


            actions.className =
                "admin-inquiry-actions";


            const newButton =
                createActionButton(
                    "Mark New"
                );


            const contactedButton =
                createActionButton(
                    "Contacted"
                );


            const closedButton =
                createActionButton(
                    "Closed"
                );


            const deleteButton =
                createActionButton(
                    "Delete",
                    "is-danger"
                );


            newButton.addEventListener(
                "click",
                () => {

                    updateInquiryStatus(
                        inquiry.id,
                        "new"
                    );

                }
            );


            contactedButton.addEventListener(
                "click",
                () => {

                    updateInquiryStatus(
                        inquiry.id,
                        "contacted"
                    );

                }
            );


            closedButton.addEventListener(
                "click",
                () => {

                    updateInquiryStatus(
                        inquiry.id,
                        "closed"
                    );

                }
            );


            deleteButton.addEventListener(
                "click",
                () => {

                    deleteInquiry(
                        inquiry.id,
                        inquiry.name
                    );

                }
            );


            actions.append(
                newButton,
                contactedButton,
                closedButton,
                deleteButton
            );


            card.append(
                meta,
                messageWrap,
                actions
            );


            inquiryList.append(
                card
            );


        }
    );


}


async function loadInquiries() {


    if (
        loadingMessage
    ) {


        loadingMessage.hidden =
            false;


        loadingMessage.textContent =
            "Loading inquiries...";


    }


    try {


        const data =
            await apiRequest(
                "/api/admin/inquiries"
            );


        renderInquiries(
            data.inquiries ||
            []
        );


        if (
            loadingMessage
        ) {

            loadingMessage.hidden =
                true;

        }


    } catch (error) {


        if (
            error.status === 401
        ) {

            showLogin();

            return;

        }


        if (
            loadingMessage
        ) {


            loadingMessage.hidden =
                false;


            loadingMessage.textContent =
                error.message ||
                "Could not load inquiries.";


        }


    }


}


async function updateInquiryStatus(
    id,
    status
) {


    try {


        await apiRequest(
            `/api/admin/inquiries/${id}/status`,
            {

                method:
                    "PATCH",

                body:
                    JSON.stringify({
                        status
                    })

            }
        );


        await loadInquiries();


    } catch (error) {


        if (
            error.status === 401
        ) {

            showLogin();

            return;

        }


        window.alert(
            error.message ||
            "Could not update the inquiry."
        );


    }


}


async function deleteInquiry(
    id,
    name
) {


    const confirmed =
        window.confirm(
            `Delete the inquiry from ${name}? This cannot be undone.`
        );


    if (
        !confirmed
    ) {

        return;

    }


    try {


        await apiRequest(
            `/api/admin/inquiries/${id}`,
            {

                method:
                    "DELETE"

            }
        );


        await loadInquiries();


    } catch (error) {


        if (
            error.status === 401
        ) {

            showLogin();

            return;

        }


        window.alert(
            error.message ||
            "Could not delete the inquiry."
        );


    }


}


if (
    loginForm
) {


    loginForm.addEventListener(
        "submit",
        async (event) => {


            event.preventDefault();


            if (
                !loginForm.checkValidity()
            ) {

                loginForm.reportValidity();

                return;

            }


            const passwordInput =
                loginForm.querySelector(
                    "#admin-password"
                );


            const loginButton =
                loginForm.querySelector(
                    "[data-login-button]"
                );


            if (
                loginButton
            ) {


                loginButton.disabled =
                    true;


                loginButton.textContent =
                    "Signing In...";


            }


            setLoginStatus(
                "Checking password..."
            );


            try {


                await apiRequest(
                    "/api/admin/login",
                    {

                        method:
                            "POST",

                        body:
                            JSON.stringify({

                                password:
                                    passwordInput
                                        ? passwordInput.value
                                        : ""

                            })

                    }
                );


                loginForm.reset();


                setLoginStatus("");


                showDashboard();


                await loadInquiries();


            } catch (error) {


                setLoginStatus(
                    error.message ||
                    "Could not sign in.",
                    "is-error"
                );


            } finally {


                if (
                    loginButton
                ) {


                    loginButton.disabled =
                        false;


                    loginButton.textContent =
                        "Sign In";


                }


            }


        }
    );


}


if (
    logoutButton
) {


    logoutButton.addEventListener(
        "click",
        async () => {


            try {


                await apiRequest(
                    "/api/admin/logout",
                    {

                        method:
                            "POST",

                        body:
                            JSON.stringify({})

                    }
                );


            } catch (error) {

            }


            showLogin();


        }
    );


}


async function initializeAdmin() {


    try {


        const data =
            await apiRequest(
                "/api/admin/session"
            );


        if (
            data.authenticated
        ) {


            showDashboard();


            await loadInquiries();


        } else {


            showLogin();


        }


    } catch (error) {


        showLogin();


    }


}


initializeAdmin();